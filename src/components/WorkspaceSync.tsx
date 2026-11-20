import { readBrandStorage, migrateWorkspaceData, isLegacyWorkspace, toLegacyWorkspace } from '@/lib/brandMigration';
import { t } from '@/i18n';
import { useEffect, useState, type ReactNode } from 'react';
import { api, ApiError } from '@/lib/api';
import { useAuthStore } from '@/store/useAuthStore';
import { useNorPadStore } from '@/store/useNorPadStore';
import { useTimerStore } from '@/store/useTimerStore';
import { setWorkspaceFlush, flushPendingEditor } from '@/lib/workspaceFlush';
import { localDay, sessionDayFor } from '@/lib/timerDay';
import { mergeWorkspace, stableSerialize } from '@/lib/workspaceMerge';
import LoadingScreen from '@/components/ui/LoadingScreen';

function snapshot() {
  const pad = useNorPadStore.getState();
  const t = useTimerStore.getState();
  return {
    norpad: { onboardingVersion: pad.onboardingVersion, notes: pad.notes, notebooks: pad.notebooks, activeNoteId: pad.activeNoteId, activeNotebookId: pad.activeNotebookId },
    timer: { sessionDay: t.sessionDay, mode: t.mode, isRunning: t.isRunning, hasStarted: t.hasStarted, task: t.task, settings: t.settings, remainingMs: t.remainingMs, deadline: t.deadline, timeLeft: t.timeLeft, pomodoroCount: t.pomodoroCount, dailyTotals: t.dailyTotals, history: t.history, dailyGoalMinutes: t.dailyGoalMinutes },
  };
}
type Data = ReturnType<typeof snapshot>;
type Payload = { data: Partial<Data>; revision: number; timerSessionDay?: boolean; timerDayMissing?: boolean };
type Outbox = Payload & { base?: Partial<Data> };
const signature = (data: Partial<Data>, dated = false) => stableSerialize({
  ...data,
  norpad: data.norpad ? { ...data.norpad, activeNoteId: null, activeNotebookId: null } : undefined,
  timer: data.timer ? { ...data.timer, sessionDay: dated ? data.timer.sessionDay : null, timeLeft: data.timer.isRunning ? 0 : data.timer.timeLeft } : undefined,
});
function normalize(raw: Partial<Data>): Data {
  const data = migrateWorkspaceData(raw) as Partial<Data>;
  const settings = { pomodoro: 1500, shortBreak: 300, longBreak: 900, ...data.timer?.settings };
  const mode = data.timer?.mode ?? 'pomodoro';
  return {
    norpad: { onboardingVersion: 0, notes: [], notebooks: [], activeNoteId: null, activeNotebookId: null, ...data.norpad },
    timer: { mode: 'pomodoro', task: '', isRunning: false, hasStarted: false, deadline: null, remainingMs: 1500000, timeLeft: 1500, pomodoroCount: 0, dailyTotals: {}, history: [], dailyGoalMinutes: 120, ...data.timer, settings, ...(!data.timer?.hasStarted && !data.timer?.isRunning ? { timeLeft: settings[mode], remainingMs: settings[mode] * 1000 } : {}), sessionDay: sessionDayFor({ ...data.timer, settings }) },
  };
}
export default function WorkspaceSync({ children }: { children: ReactNode }) {
  const userId = useAuthStore(s => s.user?.id);
  const offline = useAuthStore(s => s.offlineSession);
  const [loadedUserId, setLoadedUserId] = useState<string | null>(null);
  const [status, setStatus] = useState('');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!userId) return;
    let alive = true;
    let applying = false;
    let ready = false;
    let revision = 0;
    let legacyServer = false;
    let supportsTimerDay = false;
    let needsTimerDay = false;
    const capabilities = (response: Payload) => {
      supportsTimerDay = response.timerSessionDay === true;
      needsTimerDay = supportsTimerDay && (response.timerDayMissing === true || !/^\d{4}-\d{2}-\d{2}$/.test(response.data.timer?.sessionDay ?? ''));
    };
    let base = normalize({});
    let running: Promise<void> | null = null;
    let revisionEndpoint = true;
    let lastActivity = Date.now();
    let lastCheck = Date.now();
    let interval: ReturnType<typeof setInterval> | undefined;
    let unsubscribePad = () => {};
    let unsubscribeTimer = () => {};
    const cacheKey = `anordesk-outbox-${userId}`;
    const baseKey = `anordesk-workspace-base-${userId}`;
    const rememberBase = () => {
      try { localStorage.setItem(baseKey, JSON.stringify({ data: base, revision, timerSessionDay: supportsTimerDay, timerDayMissing: needsTimerDay })); }
      catch { setStatus(t('Offline backup storage is full. Keep this page open until changes sync.')); }
    };
    const retain = () => {
      if (!alive || applying || !ready) return;
      const data = snapshot();
      try {
        if (needsTimerDay || signature(data, supportsTimerDay) !== signature(base, supportsTimerDay)) localStorage.setItem(cacheKey, JSON.stringify({ data, revision, base }));
        else localStorage.removeItem(cacheKey);
      } catch { setStatus(t('Offline backup storage is full. Keep this page open until changes sync.')); }
    };
    const apply = (data: Partial<Data>, restoreSelection = false) => {
      applying = true;
      const normalized = normalize(data);
      try {
        const previous = useNorPadStore.getState();
        let expanded: unknown = previous.expandedNotebookIds;
        let savedPad: { expandedNotebookIds?: unknown; activeNoteId?: string | null; activeNotebookId?: string | null } | null = null;
        if (!ready) {
          try { savedPad = JSON.parse(readBrandStorage(`anordesk-pad-${userId}`) ?? 'null')?.state ?? null; expanded = savedPad?.expandedNotebookIds; }
          catch { expanded = []; }
        }
        const ids = new Set(normalized.norpad.notebooks.map(book => book.id));
        if (restoreSelection && savedPad) {
          if (savedPad.activeNoteId === null || normalized.norpad.notes.some(note => note.id === savedPad.activeNoteId)) normalized.norpad.activeNoteId = savedPad.activeNoteId ?? null;
          if (savedPad.activeNotebookId === null || ids.has(savedPad.activeNotebookId ?? '')) normalized.norpad.activeNotebookId = savedPad.activeNotebookId ?? null;
        }
        const expandedNotebookIds = (Array.isArray(expanded) ? expanded : []).filter((id): id is string => typeof id === 'string' && ids.has(id));
        const selectedBook = normalized.norpad.notes.find(note => note.id === normalized.norpad.activeNoteId)?.notebookId;
        if (selectedBook && (!ready || previous.activeNoteId !== normalized.norpad.activeNoteId) && !expandedNotebookIds.includes(selectedBook)) expandedNotebookIds.push(selectedBook);
        useNorPadStore.setState({ ...normalized.norpad, expandedNotebookIds });
        const completion = useTimerStore.getState().completion;
        const keepCompletion = ready && completion && !normalized.timer.hasStarted && normalized.timer.mode === completion.nextMode;
        useTimerStore.setState({ ...normalized.timer, today: localDay(), announcement: '', completion: keepCompletion ? completion : null });
        useTimerStore.getState().tick();
      } finally { applying = false; }
    };
    const acceptRemote = (response: Payload) => {
      if (!alive) return;
      flushPendingEditor();
      const merged = mergeWorkspace<Data>(base, snapshot(), normalize(response.data), t('Recovered copy'));
      capabilities(response);
      legacyServer = isLegacyWorkspace(response.data);
      base = normalize(response.data);
      revision = response.revision;
      rememberBase();
      apply(merged);
      retain();
    };
    const sync = async (pull = false): Promise<void> => {
      if (!alive) return;
      if (offline) { flushPendingEditor(); retain(); if (pull) throw new ApiError(t('offline.syncRequired'), 0); return; }
      if (running) { await running; return sync(pull); }
      running = (async () => {
        try {
          flushPendingEditor();
          if (pull) {
            let changed = true;
            if (revisionEndpoint) {
              try {
                const remote = await api<{ revision: number }>('/workspace/revision/');
                changed = remote.revision !== revision;
              } catch (error) {
                if (!(error instanceof ApiError) || ![404, 405].includes(error.status)) throw error;
                revisionEndpoint = false;
              }
            }
            if (!alive) return;
            if (changed) {
              const response = await api<Payload>('/workspace/');
              if (!alive) return;
              if (response.revision !== revision) acceptRemote(response);
            }
          }
          // Bound contention retries; the next interval retries without discarding edits.
          for (let attempt = 0; alive && attempt < 3; attempt++) {
            flushPendingEditor();
            const data = snapshot();
            if (!needsTimerDay && signature(data, supportsTimerDay) === signature(base, supportsTimerDay)) { retain(); setStatus(''); return; }
            retain();
            try {
              const wire = { ...data, timer: { ...data.timer } };
              if (!supportsTimerDay) delete (wire.timer as Partial<Data['timer']>).sessionDay;
              const response = await api<Payload>('/workspace/', { method: 'PUT', body: JSON.stringify({ data: legacyServer ? toLegacyWorkspace(wire) : wire, revision }) });
              if (!alive) return;
              capabilities(response);
              legacyServer = isLegacyWorkspace(response.data);
              base = normalize(response.data);
              revision = response.revision;
              rememberBase();
              retain();
              setStatus('');
              return;
            } catch (error) {
              if (!(error instanceof ApiError) || error.status !== 409) throw error;
              const remote = await api<Payload>('/workspace/');
              if (!alive) return;
              acceptRemote(remote);
            }
          }
          if (alive) throw new ApiError(t('error.conflict'), 409);
        } catch (error) {
          if (alive) setStatus(t(error instanceof ApiError && error.status === 409 ? 'Syncing changes from your other device…' : 'Offline · changes preserved on this device. Retrying…'));
          throw error;
        }
      })();
      try { await running; } finally { running = null; }
    };
    const load = async () => {
      try {
        flushPendingEditor();
        let response: Payload;
        if (offline) {
          const cached = JSON.parse(localStorage.getItem(baseKey) ?? 'null');
          if (!cached || !Number.isInteger(cached.revision) || !cached.data || typeof cached.data !== 'object') throw new Error(t('offline.notPrepared'));
          response = cached;
        } else response = await api<Payload>('/workspace/');
        if (!alive) return;
        capabilities(response);
        legacyServer = isLegacyWorkspace(response.data);
        const remoteData = normalize(response.data);
        revision = response.revision;
        const cachedBaseRaw = localStorage.getItem(baseKey);
        const previousBase = cachedBaseRaw ? normalize(JSON.parse(cachedBaseRaw)?.data ?? {}) : base;
        base = remoteData;
        if (!offline) rememberBase();
        let pending: Outbox | null = null;
        try { const raw = readBrandStorage(cacheKey); pending = raw ? JSON.parse(raw) : null; }
        catch { setStatus(t('Unable to restore local backup. Server data is available.')); }

        flushPendingEditor();
        const currentLocal = snapshot();
        const hasLocalEdits = signature(currentLocal) !== signature(base);
        const localSource = pending?.data ?? (hasLocalEdits ? currentLocal : null);
        const mergeBase = pending?.base ?? (pending ? (pending.revision === revision ? base : {}) : previousBase);

        const data = localSource ? mergeWorkspace<Data>(mergeBase, localSource, remoteData, t('Recovered copy')) : remoteData;
        useNorPadStore.persist.setOptions({ name: `anordesk-pad-${userId}` });
        useTimerStore.persist.setOptions({ name: `anordesk-timer-${userId}` });
        apply(data, !pending);
        ready = true;
        unsubscribePad = useNorPadStore.subscribe(retain);
        unsubscribeTimer = useTimerStore.subscribe(retain);
        if (!offline && !pending && !hasLocalEdits && revision === 0 && !(migrateWorkspaceData(response.data) as Partial<Data>).norpad) useNorPadStore.getState().addGuide();
        useTimerStore.getState().tick();
        retain();
        setLoadedUserId(userId);
        setLoadError(null);
        setWorkspaceFlush((pull = false) => sync(pull));
        if (!offline && (pending || hasLocalEdits)) {
          void sync(false).catch(() => {});
        }
        if (!offline) interval = setInterval(() => {
          if (!alive || running) return;
          const now = Date.now();
          const pull = document.visibilityState !== 'hidden' && now - lastCheck >= (now - lastActivity < 60_000 ? 10_000 : 60_000);
          if (pull) lastCheck = now;
          void sync(pull).catch(() => {});
        }, 1500);
      } catch (error) {
        if (alive) setLoadError(error instanceof Error ? error.message : t('Unable to load workspace'));
      }
    };
    const activity = () => { lastActivity = Date.now(); };
    const wake = () => { if (alive && ready && document.visibilityState !== 'hidden') { lastCheck = Date.now(); activity(); void sync(true).catch(() => {}); } };
    const visibilityChanged = () => { if (document.visibilityState === 'visible') wake(); };
    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (!ready) return;
      flushPendingEditor();
      if (localStorage.getItem(cacheKey)) { event.preventDefault(); event.returnValue = ''; }
    };
    window.addEventListener('beforeunload', beforeUnload);
    window.addEventListener('online', wake);
    window.addEventListener('focus', wake);
    window.addEventListener('pageshow', wake);
    window.addEventListener('pointerdown', activity, { passive: true });
    window.addEventListener('keydown', activity);
    document.addEventListener('visibilitychange', visibilityChanged);
    void load();
    return () => {
      flushPendingEditor();
      if (ready) { retain(); }
      alive = false;
      setWorkspaceFlush(null);
      clearInterval(interval);
      unsubscribePad(); unsubscribeTimer();
      window.removeEventListener('beforeunload', beforeUnload);
      window.removeEventListener('online', wake);
      window.removeEventListener('focus', wake);
      window.removeEventListener('pageshow', wake);
      window.removeEventListener('pointerdown', activity);
      window.removeEventListener('keydown', activity);
      document.removeEventListener('visibilitychange', visibilityChanged);
    };
  }, [userId, retry, offline]);
  if (!userId || loadedUserId !== userId) return <LoadingScreen message={loadError ?? t('Loading your workspace…')} onRetry={loadError ? () => { setLoadError(null); setRetry(value => value + 1); } : undefined} />;
  return <>{status && <div role="status" className="fixed inset-x-3 top-3 z-[60] mx-auto max-w-lg rounded-xl border border-amber-400/20 bg-[#18140f]/95 px-4 py-3 text-sm text-amber-200 shadow-lg backdrop-blur-xl">{status}</div>}{children}</>;
}
