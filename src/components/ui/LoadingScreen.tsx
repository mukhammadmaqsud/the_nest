import { t } from '@/i18n';
import { useEffect, useState } from 'react';

interface LoadingScreenProps { message?: string; onRetry?: () => void; onSignIn?: () => void; onSignOut?: () => Promise<void> }
export default function LoadingScreen({ message = t('Loading…'), onRetry, onSignIn, onSignOut }: LoadingScreenProps) {
  const [slow, setSlow] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [error, setError] = useState('');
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
          {onSignIn && <button type="button" onClick={onSignIn} className="mt-2 min-h-11 rounded-xl px-4 text-sm text-accent-soft">{t('Sign in')}</button>}
          {onSignOut && <button type="button" disabled={leaving} className="mt-2 min-h-11 rounded-xl px-4 text-xs text-accent-soft disabled:opacity-50" onClick={() => {
            setLeaving(true); setError('');
            void onSignOut().catch(failure => setError(failure instanceof Error ? failure.message : t('error.generic'))).finally(() => setLeaving(false));
          }}>{t('devices.otherAccount')}</button>}
          {error && <p className="mt-3 text-xs leading-5 text-rose-300">{error}</p>}
        </> : <>
          <span aria-hidden="true" className="h-8 w-8 rounded-full border-2 border-white/10 border-t-zinc-300 motion-safe:animate-[spin_900ms_linear_infinite]" />
          <p className="sr-only">{message}</p>
          {slow && <p className="absolute left-1/2 top-full mt-5 w-64 -translate-x-1/2 text-xs leading-5 text-zinc-400">{t('The server is waking up. Please wait a moment…')}</p>}
        </>}
      </div>
    </div>
  );
}
