import { useEffect } from 'react';
import { useAuthStore } from '@/store/useAuthStore';
import { flushProgressQueue } from './progressQueue';

export default function CourseProgressSync() {
  const userId = useAuthStore((state) => state.user?.id);
  useEffect(() => {
    if (!userId) return;
    let alive = true;
    let pending = false;
    const wake = () => {
      if (!alive || pending || !navigator.onLine || document.visibilityState === 'hidden') return;
      pending = true;
      void flushProgressQueue(userId, () => alive).finally(() => {
        pending = false;
      });
    };
    const initial = setTimeout(wake, 0);
    const timer = setInterval(wake, 15_000);
    window.addEventListener('online', wake);
    window.addEventListener('focus', wake);
    document.addEventListener('visibilitychange', wake);
    return () => {
      alive = false;
      clearTimeout(initial);
      clearInterval(timer);
      window.removeEventListener('online', wake);
      window.removeEventListener('focus', wake);
      document.removeEventListener('visibilitychange', wake);
    };
  }, [userId]);
  return null;
}
