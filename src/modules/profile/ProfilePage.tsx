import { t, formatNumber, type TranslationKey } from '@/i18n';
import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { ArrowUpRight, Clock3, Globe, Settings2, Target, Trophy } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuthStore, type Profile } from '@/store/useAuthStore';
import { useTimerStore } from '@/store/useTimerStore';
import PublicProfile from './PublicProfile';
import ProfileHero from './ProfileHero';
import ProfileShareActions from './ProfileShareActions';
import ProfileSettings from './ProfileSettings';

const panel = 'rounded-2xl border border-white/[0.08] bg-white/[0.025] p-4 sm:p-6';

function ProfileContent() {
  const { search } = useLocation();
  const { nickname } = useParams();
  const user = useAuthStore(s => s.user)!;
  const history = useTimerStore(s => s.history);
  const dailyGoal = useTimerStore(s => s.dailyGoalMinutes);
  const [remoteProfile, setRemoteProfile] = useState<Partial<Profile>>({});
  const [message, setMessage] = useState('');
  const [messageError, setMessageError] = useState(false);
  const [editing, setEditing] = useState(() => new URLSearchParams(search).get('view') === 'settings');
  const [loadedNickname, setLoadedNickname] = useState<string | undefined>();
  const own = !nickname || nickname === user.profile.nickname;
  const profile = own ? user.profile : remoteProfile;
  const isTeacher = (own ? user.role : profile.role) === 'TEACHER';

  useEffect(() => {
    let alive = true;
    if (!own) void api<Partial<Profile>>(`/profiles/${nickname}/`).then(result => {
      if (alive) { setRemoteProfile(result); setLoadedNickname(nickname); }
    }).catch(error => { if (alive) { setMessage(error.message); setMessageError(true); } });
    return () => { alive = false; };
  }, [nickname, own]);
  const visible = own || profile.isPublic;
  const focusSeconds = own ? history.reduce((sum, session) => sum + session.focusSeconds, 0) : profile.focusSeconds ?? 0;
  const interests = (profile.interests ?? []).map(value => value.trim()).filter(Boolean);
  const avatarUrl = profile.avatar;

  if (!own && loadedNickname !== nickname) return <div className="p-10 text-accent-soft">{message || t("Opening profile…")}</div>;
  if (!own) return <div className="h-full overflow-y-auto"><PublicProfile profile={profile} viewerTeacher={user.role === 'TEACHER'} /></div>;

  if (editing) return <ProfileSettings onClose={() => setEditing(false)} />;

  return <div className="relative isolate h-full overflow-y-auto bg-[var(--theme-canvas)]">
    <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[560px] theme-ambient profile-ambient" />
    <div className="mx-auto max-w-4xl px-4 py-5 sm:px-8 sm:py-8">
      <div className="mb-5 flex items-center justify-between gap-3">
        <h1 className="text-base font-medium text-zinc-100 sm:text-lg">{editing ? t('Settings') : t('Profile')}</h1>
        {own && <div className="flex shrink-0 rounded-full border border-white/10 bg-white/[0.025] p-1" role="group" aria-label={t('Profile navigation')}>
          <button type="button" onClick={() => setEditing(false)} aria-pressed={!editing} className={`motion-press rounded-full px-3 py-2 text-xs transition-colors ${!editing ? 'bg-accent-muted text-accent-soft' : 'text-zinc-400'}`}>{t('Profile')}</button>
          <button type="button" onClick={() => { setEditing(true); setMessage(''); }} aria-pressed={editing} className={`motion-press flex items-center justify-center gap-1.5 rounded-full px-3 py-2 text-xs transition-colors ${editing ? 'bg-accent-muted text-accent-soft' : 'text-zinc-400'}`}><Settings2 size={14} />{t('Settings')}</button>
        </div>}
      </div>

      {!editing && <ProfileHero profile={{ ...profile, role: user.role, avatar: avatarUrl }} actionsClassName="grid grid-cols-[auto_minmax(0,1fr)] items-stretch gap-2 sm:flex sm:gap-2.5" actions={<>
        <ProfileShareActions profile={profile} className="self-stretch" />
        <Link to={isTeacher ? '/teacher' : '/app/timer'} className="app-button app-button-primary min-w-0"><span className="[text-wrap:balance]">{isTeacher ? t('Teacher workspace') : t('Start Focus Session')}</span><ArrowUpRight size={15} className="shrink-0" /></Link>
      </>} />}

      {own && !editing && !user.profile.onboardingComplete && <button onClick={() => setEditing(true)} className="mt-4 flex w-full items-center justify-between gap-3 rounded-xl border border-accent bg-accent-muted px-4 py-3 text-left text-sm text-accent-soft">{t('Complete your profile')}<ArrowUpRight size={16} /></button>}

      {message && <p role={messageError ? 'alert' : 'status'} className={`mt-5 rounded-2xl border p-4 text-sm ${messageError ? 'border-rose-400/20 bg-rose-400/[0.06] text-rose-200' : 'border-[var(--accent-border)] bg-accent-muted text-accent-soft'}`}>{message}</p>}

      {visible && !editing && <>
        {!isTeacher && <div className="mt-4 grid grid-cols-3 divide-x divide-white/[0.08] overflow-hidden rounded-2xl border border-white/[0.08] bg-[var(--ui-surface)]">
          {[{ icon: Clock3, label: t("Focus Time"), value: formatNumber(focusSeconds / 3600, { minimumFractionDigits: 1, maximumFractionDigits: 1 }), unit: t("hoursShort") }, ...(own ? [{ icon: Trophy, label: t("Sessions"), value: String(history.length), unit: t("All time") }, { icon: Target, label: t("Daily goal"), value: formatNumber(dailyGoal / 60), unit: t("hoursShort") }] : [])].map(({ icon: Icon, label, value, unit }) => <article key={label} className="min-w-0 px-2.5 py-4 sm:p-5"><p className="flex min-h-8 gap-2 text-[11px] leading-4 text-zinc-400 sm:min-h-0 sm:items-center sm:text-xs"><Icon size={15} className="hidden shrink-0 sm:block" /><span className="min-w-0">{label}</span></p><p className="mt-3 text-2xl font-medium tracking-tight text-white">{value}<span className="mt-1 block text-[11px] font-normal leading-4 tracking-normal text-zinc-400">{unit}</span></p></article>)}
        </div>}
        <div className="mt-5 grid gap-5 lg:grid-cols-[1.1fr_0.9fr]">
          <div className={panel}><h2 className="text-sm font-medium text-zinc-200">{t("A little about me")}</h2><p className="mt-3 whitespace-pre-wrap break-words text-sm leading-6 text-zinc-400">{profile.bio || (own ? t("Your story belongs here. Add a few words about who you are and what makes you curious.") : t("Still writing their story."))}</p><div className="mt-6 flex flex-wrap gap-2">{interests.map((interest, index) => <span key={`${interest}-${index}`} className="max-w-full break-words rounded-full border border-[var(--accent-border)] bg-accent-muted px-3 py-1.5 text-xs text-accent-soft">{interest}</span>)}</div></div>
          <div className="relative overflow-hidden rounded-2xl border border-[var(--accent-border)] bg-accent-muted p-5 sm:p-6"><p className="flex items-center gap-2 text-xs font-medium text-accent-soft"><Target size={15} aria-hidden="true" />{isTeacher ? t('Teaching goal') : t('Current goal')}</p><h2 className="relative mt-3 break-words text-xl font-medium leading-snug tracking-tight text-zinc-100">{profile.currentGoal || t('Set your current goal in Edit profile.')}</h2></div>
        </div>
        {Object.keys(profile.socials ?? {}).length > 0 && <div className="mt-5 flex flex-wrap gap-3">{Object.entries(profile.socials ?? {}).map(([label, url]) => <a key={label} href={url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.025] px-4 py-2.5 text-xs capitalize text-zinc-400 transition-all duration-300 hover:border-accent hover:bg-accent-muted hover:text-accent-soft"><Globe size={13} />{t(`social.${label}` as TranslationKey)}<ArrowUpRight size={12} /></a>)}</div>}
      </>}


    </div>
  </div>;
}

export default function ProfilePage() {
  const { nickname } = useParams();
  const userId = useAuthStore(s => s.user?.id);
  return <ProfileContent key={nickname ?? userId} />;
}
