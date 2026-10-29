import { useEffect, useSyncExternalStore } from 'react';
import { BellRing } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import Modal from '@/components/ui/Modal';
import { useTimerStore } from '@/store/useTimerStore';
import { useAuthStore } from '@/store/useAuthStore';
import { t } from '@/i18n';
import { closeTimerNotification, completionCopy, deliverTimerCompletion, prepareTimerSound, stopTimerSound, timerAlerts } from './alerts';

/** Mount once in the host shell, independently of the Timer view. */
export default function TimerRuntime() {
  const completion = useTimerStore(s => s.completion);
  const running = useTimerStore(s => s.isRunning);
  const account = useAuthStore(s => s.user?.id);
  const preferences = useSyncExternalStore(timerAlerts.subscribe, timerAlerts.getSnapshot, timerAlerts.getServerSnapshot);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  useEffect(() => {
    if (!account) return;
    let alive = true;
    let lastId: string | null = null;
    const notify = () => {
      const event = useTimerStore.getState().completion;
      if (!event) { stopTimerSound(); return; }
      if (event.id === lastId) return;
      lastId = event.id;
      void deliverTimerCompletion(event, account, () => alive && useAuthStore.getState().user?.id === account && useTimerStore.getState().completion?.id === event.id);
    };
    const unsubscribe = useTimerStore.subscribe(notify);
    const tick = () => useTimerStore.getState().tick();
    tick(); notify();
    const id = window.setInterval(tick, 200);
    document.addEventListener('visibilitychange', tick);
    window.addEventListener('focus', tick);
    return () => {
      alive = false; unsubscribe(); stopTimerSound();
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', tick);
      window.removeEventListener('focus', tick);
    };
  }, [account, preferences]);
  useEffect(() => {
    const open = () => navigate('/app/timer');
    const message = (event: MessageEvent) => { if (event.data?.type === 'ANORDESK_TIMER_OPEN') open(); };
    window.addEventListener('anordesk:timer-open', open);
    navigator.serviceWorker?.addEventListener('message', message);
    return () => { window.removeEventListener('anordesk:timer-open', open); navigator.serviceWorker?.removeEventListener('message', message); };
  }, [navigate]);
  useEffect(() => {
    if (!running || !preferences.sound) return;
    // A restored/synced running timer has a fresh AudioContext after reload.
    // The first real interaction re-arms it without asking for extra permission.
    const remove = () => { document.removeEventListener('pointerdown', unlock, true); document.removeEventListener('keydown', unlock, true); };
    const unlock = () => { void prepareTimerSound().then(ready => { if (ready) remove(); }); };
    document.addEventListener('pointerdown', unlock, { capture: true, passive: true });
    document.addEventListener('keydown', unlock, { capture: true, passive: true });
    return remove;
  }, [running, preferences.sound]);
  useEffect(() => {
    if (!running || !preferences.keepAwake || !('wakeLock' in navigator)) return;
    let alive = true;
    let lock: WakeLockSentinel | null = null;
    let requesting = false;
    const acquire = async () => {
      if (!alive || requesting || document.visibilityState !== 'visible' || lock && !lock.released) return;
      requesting = true;
      try {
        const next = await navigator.wakeLock.request('screen');
        if (alive) lock = next; else await next.release();
      } catch { /* Power saving/OS policy can refuse screen wake lock. */ }
      finally { requesting = false; }
    };
    void acquire();
    const visible = () => { void acquire(); };
    document.addEventListener('visibilitychange', visible);
    return () => { alive = false; void lock?.release().catch(() => {}); document.removeEventListener('visibilitychange', visible); };
  }, [running, preferences.keepAwake]);
  if (!completion) return null;
  const copy = completionCopy(completion);
  const dismiss = () => { stopTimerSound(); if (account) void closeTimerNotification(account, completion.id); useTimerStore.getState().dismissCompletion(); };
  const inTimer = pathname === '/app/timer' || pathname === '/teacher/timer';
  return <Modal compact title={copy.title} onClose={dismiss} className="timer-completion-dialog">
    <div role="status" className="flex items-start gap-3"><BellRing size={23} className="mt-1 shrink-0 text-accent-soft" aria-hidden="true" /><div><p className="text-sm leading-6 text-zinc-300">{copy.body}</p>{preferences.sound && <p className="mt-2 text-xs leading-5 text-zinc-400">{t('timerAlert.repeats')}</p>}</div></div>
    <div className="mt-5 flex flex-wrap justify-end gap-2"><button type="button" onClick={dismiss} className="app-button app-button-secondary">{t('timerAlert.stop')}</button>{inTimer ? <button type="button" onClick={() => { dismiss(); void prepareTimerSound(); useTimerStore.getState().start(); }} disabled={completion.nextMode === 'pomodoro' && !useTimerStore.getState().task.trim()} className="app-button app-button-primary">{t(completion.nextMode === 'pomodoro' ? 'timerAlert.startFocus' : 'timerAlert.startBreak')}</button> : <button type="button" onClick={() => { dismiss(); navigate('/app/timer'); }} className="app-button app-button-primary">{t('Open full timer')}</button>}</div>
  </Modal>;
}
