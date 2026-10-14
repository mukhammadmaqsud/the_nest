import { t } from '@/i18n';
import { useEffect, useState } from 'react';
import Logo from './Logo';

interface LoadingScreenProps { message?: string; onRetry?: () => void }
export default function LoadingScreen({ message = t('Loading…'), onRetry }: LoadingScreenProps) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 10_000);
    return () => clearTimeout(timer);
  }, []);
  return (
    <div className="fixed inset-0 z-[100] grid min-h-[100dvh] w-screen place-items-center overflow-hidden bg-[#0c080b] px-6">
      <div aria-hidden="true" className="pointer-events-none absolute left-1/2 top-1/2 h-[28rem] w-[28rem] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,rgba(190,18,60,0.16),transparent_65%)]" />
      <div role={onRetry ? 'alert' : 'status'} aria-live="polite" className="relative flex max-w-sm flex-col items-center text-center">
        <div aria-hidden="true" className="relative grid h-32 w-32 place-items-center">
          <span className="absolute inset-0 rounded-full border border-rose-300/[0.06]" />
          <span className="absolute inset-3 rounded-full border border-rose-300/[0.08]" />
          {!onRetry && <span className="absolute inset-0 rounded-full border-2 border-transparent border-t-rose-400/80 border-r-rose-400/20 motion-safe:animate-[spin_2.4s_linear_infinite]" />}
          <span className="grid h-20 w-20 place-items-center rounded-[1.6rem] border border-rose-200/15 bg-[linear-gradient(145deg,#33111c,#170b11)] shadow-[0_12px_48px_rgba(190,18,60,0.15),inset_0_1px_0_rgba(255,255,255,0.05)]">
            <Logo showText={false} iconClassName="h-11 w-11" />
          </span>
        </div>
        <p aria-hidden="true" className="mt-7 text-2xl font-semibold tracking-tight text-white">AnorDesk</p>
        <p className="mt-3 text-sm leading-6 text-rose-100/65">{message}</p>
        {!onRetry && <div aria-hidden="true" className="mt-7 h-0.5 w-32 overflow-hidden rounded-full bg-rose-200/10"><div className="h-full w-1/2 rounded-full bg-gradient-to-r from-transparent via-rose-400 to-transparent motion-safe:animate-loading-track" /></div>}
        {slow && !onRetry && <p className="mt-5 max-w-xs text-xs leading-6 text-zinc-500">{t('The server is waking up. Please wait a moment…')}</p>}
        {onRetry && <button type="button" onClick={onRetry} className="mt-6 min-h-11 rounded-xl border border-rose-300/20 bg-rose-500/10 px-5 text-sm font-semibold text-rose-200 transition hover:bg-rose-500/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-300">{t('Retry')}</button>}
      </div>
    </div>
  );
}
