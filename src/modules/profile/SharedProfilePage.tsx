import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, LoaderCircle } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { clearProfileReturn, rememberProfileReturn } from '@/lib/profileSharing';
import { t } from '@/i18n';
import { useAuthStore, type Profile } from '@/store/useAuthStore';
import Logo from '@/components/ui/Logo';
import PublicProfile from './PublicProfile';

export default function SharedProfilePage() {
  const { nickname } = useParams();
  const user = useAuthStore(state => state.user);
  const userId = user?.id;
  const [profile, setProfile] = useState<Partial<Profile> | null>(null);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let alive = true;
    const controller = new AbortController();
    if (userId) clearProfileReturn();
    void api<Partial<Profile>>(`/profiles/${encodeURIComponent(nickname ?? '')}/`, { signal: controller.signal }).then(value => { if (alive) setProfile(value); }).catch(failure => { if (alive) setError(failure instanceof ApiError && failure.status === 404 ? t('profile.notFound') : failure instanceof Error ? failure.message : t('error.generic')); });
    return () => { alive = false; controller.abort(); };
  }, [nickname, userId, retry]);
  return <div className="classic-page h-full min-h-0 overflow-y-auto bg-[var(--theme-canvas)]">
    {!user && <header className="mx-auto flex max-w-4xl items-center justify-between gap-4 px-5 py-5 sm:px-8"><Link to="/" aria-label="AnorDesk"><Logo iconClassName="h-9 w-9" /></Link><Link to="/auth" onClick={() => rememberProfileReturn(nickname ?? '')} className="rounded-xl border border-white/10 px-4 py-2.5 text-sm text-zinc-300">{t('Sign in')}</Link></header>}
    {profile ? <PublicProfile profile={profile} viewerTeacher={user?.role === 'TEACHER'} authenticated={!!user} /> : <main className="mx-auto max-w-4xl px-5 py-12">{error ? <div role="alert" className="rounded-2xl border border-white/10 p-6"><p className="text-sm leading-6 text-zinc-400">{error}</p><button className="mt-4 text-sm text-accent-soft" onClick={() => { setError(''); setRetry(value => value + 1); }}>{t('Retry')}</button><Link to="/" className="mt-6 flex items-center gap-2 text-sm text-zinc-500"><ArrowLeft size={16} />{t('Back to home')}</Link></div> : <div role="status" className="flex items-center gap-3 text-sm text-zinc-500"><LoaderCircle size={19} className="animate-spin" />{t('Opening profile…')}</div>}</main>}
  </div>;
}
