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
    <div className="fixed inset-0 z-[100] grid min-h-[100dvh] place-items-center bg-[var(--theme-canvas)] px-6">
      <div role={onRetry ? 'alert' : 'status'} aria-live="polite" className="flex w-full max-w-xs flex-col items-center text-center">
        <div className="flex items-center justify-center gap-3">
          {!onRetry && <span aria-hidden="true" className="h-4 w-4 shrink-0 rounded-full border-2 border-white/10 border-t-[var(--accent-text)] motion-safe:animate-spin" />}
          <p className="text-sm leading-6 text-zinc-400">{message}</p>
        </div>
        {slow && !onRetry && <p className="mt-3 text-xs leading-5 text-zinc-500">{t('The server is waking up. Please wait a moment…')}</p>}
        {onRetry && <button type="button" onClick={onRetry} className="mt-4 min-h-11 rounded-xl border border-white/10 px-5 text-sm font-medium text-accent-soft transition-colors hover:bg-accent-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-soft">{t('Retry')}</button>}
      </div>
    </div>
  );
}
