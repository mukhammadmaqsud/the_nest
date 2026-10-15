import { t } from '@/i18n';
import { useEffect, useState } from 'react';

interface LoadingScreenProps { message?: string; onRetry?: () => void }
export default function LoadingScreen({ message = t('Loading…'), onRetry }: LoadingScreenProps) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (onRetry) return;
    const timer = setTimeout(() => setSlow(true), 10_000);
    return () => clearTimeout(timer);
  }, [onRetry]);
  return (
    <div className="fixed inset-0 z-[100] grid place-items-center bg-[var(--theme-canvas)] px-6">
      <div role={onRetry ? 'alert' : 'status'} aria-live="polite" className="relative flex w-full max-w-xs flex-col items-center text-center">
        {onRetry ? <>
          <p className="text-sm leading-6 text-zinc-400">{message}</p>
          <button type="button" onClick={onRetry} className="mt-4 min-h-11 rounded-xl border border-white/10 px-5 text-sm font-medium text-zinc-200 transition-colors hover:bg-white/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-400">{t('Retry')}</button>
        </> : <>
          <span aria-hidden="true" className="h-8 w-8 rounded-full border-2 border-white/10 border-t-zinc-300 motion-safe:animate-[spin_900ms_linear_infinite]" />
          <p className="sr-only">{message}</p>
          {slow && <p className="absolute left-1/2 top-full mt-5 w-64 -translate-x-1/2 text-xs leading-5 text-zinc-500">{t('The server is waking up. Please wait a moment…')}</p>}
        </>}
      </div>
    </div>
  );
}
