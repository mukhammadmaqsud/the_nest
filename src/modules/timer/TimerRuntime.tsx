import { useEffect } from 'react';
import { useTimerStore } from '@/store/useTimerStore';

/** Mount once in the host shell, independently of the Timer view. */
export default function TimerRuntime() {
  const announcement = useTimerStore(s => s.announcement);
  useEffect(() => {
    const tick = () => useTimerStore.getState().tick();
    tick();
    const id = window.setInterval(tick, 200);
    document.addEventListener('visibilitychange', tick);
    window.addEventListener('focus', tick);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', tick);
      window.removeEventListener('focus', tick);
    };
  }, []);
  return <p role="status" className="sr-only">{announcement}</p>;
}
