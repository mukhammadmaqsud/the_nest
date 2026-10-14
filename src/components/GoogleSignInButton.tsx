import { useEffect, useState } from 'react';
import { LoaderCircle } from 'lucide-react';
import { t } from '@/i18n';
import { googleStartUrl } from '@/lib/googleSignIn';
import type { UserRole } from '@/store/useAuthStore';

export default function GoogleSignInButton({ role }: { role: UserRole }) {
  const [redirecting, setRedirecting] = useState(false);
  useEffect(() => {
    const restored = () => setRedirecting(false);
    window.addEventListener('pageshow', restored);
    return () => window.removeEventListener('pageshow', restored);
  }, []);
  return <a href={googleStartUrl(role)} aria-disabled={redirecting} aria-busy={redirecting}
    onClick={event => { if (redirecting) event.preventDefault(); else setRedirecting(true); }}
    className="motion-press flex min-h-12 items-center justify-center gap-3 rounded-xl border border-white/10 bg-white px-5 py-3 text-sm font-medium text-zinc-900 shadow-sm transition hover:bg-zinc-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent-soft aria-disabled:cursor-wait aria-disabled:opacity-70">
    {redirecting ? <LoaderCircle aria-hidden="true" size={20} className="motion-safe:animate-spin" /> : <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5 shrink-0"><path fill="#4285F4" d="M21.6 12.2c0-.7-.1-1.4-.2-2.1H12v4h5.4a4.6 4.6 0 0 1-2 3v2.6h3.3c1.9-1.8 2.9-4.3 2.9-7.5Z"/><path fill="#34A853" d="M12 22c2.7 0 5-.9 6.7-2.4l-3.3-2.6c-.9.6-2 1-3.4 1-2.6 0-4.8-1.7-5.6-4.1H3v2.7A10 10 0 0 0 12 22Z"/><path fill="#FBBC05" d="M6.4 13.9a6 6 0 0 1 0-3.8V7.4H3a10 10 0 0 0 0 9.2l3.4-2.7Z"/><path fill="#EA4335" d="M12 6c1.5 0 2.8.5 3.9 1.5l2.9-2.9A9.6 9.6 0 0 0 12 2a10 10 0 0 0-9 5.4l3.4 2.7A6 6 0 0 1 12 6Z"/></svg>}
    {redirecting ? t('Redirecting to Google…') : t('Continue with Google')}
  </a>;
}
