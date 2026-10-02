import { t } from '@/i18n';
import { useEffect, useState, type ReactNode } from 'react';
import { api, ApiError } from '@/lib/api';
import { useAuthStore } from '@/store/useAuthStore';
import { useNestPadStore } from '@/store/useNestPadStore';
import { useTimerStore, localDay } from '@/store/useTimerStore';
import { setWorkspaceFlush, flushPendingEditor } from '@/lib/workspaceFlush';

function snapshot() {
  const pad = useNestPadStore.getState();
  const t = useTimerStore.getState();
  return {
    nestpad: { notes: pad.notes, notebooks: pad.notebooks, activeNoteId: pad.activeNoteId, activeNotebookId: pad.activeNotebookId },
    timer: { mode: t.mode, isRunning: t.isRunning, hasStarted: t.hasStarted, task: t.task, settings: t.settings, remainingMs: t.remainingMs, deadline: t.deadline, timeLeft: t.timeLeft, pomodoroCount: t.pomodoroCount, dailyTotals: t.dailyTotals, history: t.history, dailyGoalMinutes: t.dailyGoalMinutes },
  };
}
type Data = ReturnType<typeof snapshot>;
type Payload = { data: Partial<Data>; revision: number };
const signature = (data: Partial<Data>) => JSON.stringify({ ...data, timer: data.timer ? { ...data.timer, timeLeft: data.timer.isRunning ? 0 : data.timer.timeLeft } : undefined });

export default function WorkspaceSync({ children }: { children: ReactNode }) {
  const userId = useAuthStore(s => s.user?.id);
  const [loadedUserId, setLoadedUserId] = useState<string | null>(null);
  const [status, setStatus] = useState(t("Loading your workspace…"));
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let alive = true;
    let revision = 0;
    let saved = '';
    let running: Promise<void> | null = null;
    let conflicted = false;
    let interval: ReturnType<typeof setInterval>;
    let unsubscribePad = () => {};
    let unsubscribeTimer = () => {};
    const cacheKey = `nest-outbox-${userId}`;
    const retain = () => {
      if (!alive) return;
      const data = snapshot();
      if (signature(data) !== saved) localStorage.setItem(cacheKey, JSON.stringify({ data, revision }));
    };
    const save = async (): Promise<void> => {
      if (!alive) return;
      if (running) { await running; return save(); }
      if (!alive) return;
      flushPendingEditor();
      if (conflicted) throw new Error(t("Another device changed your workspace. Export local changes before reloading."));
      const data = snapshot();
      const current = signature(data);
      if (current === saved) return;
      retain();
      setStatus(t("Saving…"));
      running = (async () => {
        try {
          const response = await api<Payload>('/workspace/', { method: 'PUT', body: JSON.stringify({ data, revision }) });
          if (!alive) return;
          revision = response.revision;
          saved = current;
          if (signature(snapshot()) === saved) localStorage.removeItem(cacheKey);
          else retain();
          if (alive) setStatus(t("Saved to server"));
        } catch (error) {
          conflicted = error instanceof ApiError && error.status === 409;
          if (alive) setStatus(conflicted ? t("Conflict with another device. Local changes preserved; export before reloading.") : t("Offline · changes preserved on this device. Retrying…"));
          throw error;
        }
      })();
      try { await running; } finally { running = null; }
    };
    const load = async () => {
      try {
        const response = await api<Payload>('/workspace/');
        if (!alive) return;
        revision = response.revision;
        const pendingText = localStorage.getItem(cacheKey);
        const pending: Payload | null = pendingText ? JSON.parse(pendingText) : null;
        const data = pending?.data ?? response.data;
        conflicted = Boolean(pending && pending.revision !== revision && signature(pending.data) !== signature(response.data));
        useNestPadStore.persist.setOptions({ name: `nest-pad-${userId}` });
        useTimerStore.persist.setOptions({ name: `nest-timer-${userId}` });
        useNestPadStore.setState({ notes: [], notebooks: [], activeNoteId: null, activeNotebookId: null, ...data.nestpad });
        const settings = { pomodoro: 1500, shortBreak: 300, longBreak: 900 };
        useTimerStore.setState({ mode: 'pomodoro', settings, task: '', isRunning: false, hasStarted: false, deadline: null, remainingMs: 1500000, timeLeft: 1500, pomodoroCount: 0, dailyTotals: {}, history: [], dailyGoalMinutes: 120, today: localDay(), announcement: '', ...data.timer });
        saved = pending ? signature(response.data) : signature(snapshot());
        unsubscribePad = useNestPadStore.subscribe(retain);
        unsubscribeTimer = useTimerStore.subscribe(retain);
        useTimerStore.getState().tick();
        setLoadedUserId(userId ?? null);
        setStatus(conflicted ? t("Conflict with another device. Local changes preserved; export before reloading.") : pending ? t("Restored unsaved local changes") : t("Saved to server"));
        setWorkspaceFlush(save);
        interval = setInterval(() => { if (alive && !conflicted) void save().catch(() => {}); }, 1500);
      } catch (error) { if (alive) setStatus(error instanceof Error ? error.message : t("Unable to load workspace")); }
    };
    const beforeUnload = (event: BeforeUnloadEvent) => {
      flushPendingEditor();
      if (localStorage.getItem(cacheKey)) { event.preventDefault(); event.returnValue = ''; }
    };
    window.addEventListener('beforeunload', beforeUnload);
    void load();
    return () => { alive = false; setWorkspaceFlush(null); clearInterval(interval); unsubscribePad(); unsubscribeTimer(); window.removeEventListener('beforeunload', beforeUnload); };
  }, [userId, retry]);

  const exportLocal = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(snapshot(), null, 2)], { type: 'application/json' }));
    const anchor = document.createElement('a'); anchor.href = url; anchor.download = 'nest-workspace-backup.json'; anchor.click(); URL.revokeObjectURL(url);
  };
  if (!userId || loadedUserId !== userId) return <div className="flex min-h-screen w-full flex-col items-center justify-center gap-4 bg-[#09090b] text-zinc-400"><p>{status}</p><button onClick={() => setRetry(v => v + 1)} className="rounded-xl bg-accent-muted px-4 py-2 text-accent-soft">{t("Retry")}</button></div>;
  return <><div role="status" className="fixed right-5 top-5 z-50 flex gap-3 text-[10px] text-zinc-500"><span>{status}</span>{status === t("Conflict with another device. Local changes preserved; export before reloading.") && <button onClick={exportLocal} className="text-accent-soft">{t("Export local changes")}</button>}</div>{children}</>;
}
