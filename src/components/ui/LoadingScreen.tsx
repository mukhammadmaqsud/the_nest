import { t } from '@/i18n';
import Logo from './Logo';

interface LoadingScreenProps {
  message?: string;
  onRetry?: () => void;
}

export default function LoadingScreen({ message = t('Loading…'), onRetry }: LoadingScreenProps) {
  return (
    <div className="fixed inset-0 z-[100] grid min-h-[100dvh] w-screen place-items-center overflow-hidden bg-[var(--theme-canvas)] px-6">
      <div aria-hidden="true" className="pointer-events-none absolute left-1/2 top-1/2 h-72 w-72 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,var(--accent-glow),transparent_68%)] opacity-35 blur-3xl" />
      <div role={onRetry ? 'alert' : 'status'} aria-live="polite" className="relative flex max-w-sm flex-col items-center text-center">
        <div className="relative grid h-20 w-20 place-items-center">
          <span aria-hidden="true" className="absolute inset-0 rounded-full border border-accent opacity-15 motion-safe:animate-ping motion-reduce:hidden" />
          <span aria-hidden="true" className="absolute inset-1 rounded-full border border-white/[0.07] border-t-accent motion-safe:animate-spin motion-reduce:border-accent" />
          <span className="grid h-14 w-14 place-items-center rounded-2xl border border-white/[0.08] bg-white/[0.035] shadow-[0_0_32px_var(--accent-glow)] backdrop-blur-xl">
            <Logo showText={false} iconClassName="h-7 w-7" />
          </span>
        </div>
        <p className="mt-5 text-sm font-medium text-zinc-300">{message}</p>
        {!onRetry && (
          <span aria-hidden="true" className="mt-3 flex items-center gap-1.5">
            {[0, 1, 2].map(index => (
              <span key={index} className="h-1 w-1 rounded-full bg-accent motion-safe:animate-pulse" style={{ animationDelay: `${index * 180}ms` }} />
            ))}
          </span>
        )}
        {onRetry && (
          <button type="button" onClick={onRetry} className="mt-6 min-h-11 rounded-xl border border-accent bg-accent-muted px-5 text-sm font-semibold text-accent-soft transition duration-300 hover:bg-accent hover:text-accent-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
            {t('Retry')}
          </button>
        )}
      </div>
    </div>
  );
}
