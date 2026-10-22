import { t, formatNumber, type TranslationKey } from '@/i18n';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { learningReturn } from '@/lib/learningReturn';
import { ArrowUpRight, Camera, Check, Clock3, Globe, Settings2, Sparkles, Target, Trophy, X } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuthStore, type Profile } from '@/store/useAuthStore';
import { useTimerStore } from '@/store/useTimerStore';
import AccountActions from './AccountActions';
import ThemeSettings from './ThemeSettings';
import { AppUpdateSettings } from '@/components/AppUpdates';
import PublicProfile from './PublicProfile';
import ProfileHero from './ProfileHero';
import ProfileShareActions from './ProfileShareActions';
import { pendingProfileReturn } from '@/lib/profileSharing';
import { pendingChatReturn } from '@/lib/chatReturn';

const input = 'mt-2 w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-sm text-zinc-200 outline-none transition-all duration-300 placeholder:text-zinc-600 focus:border-accent focus:shadow-[0_0_0_3px_var(--accent-muted)]';
const panel = 'rounded-2xl border border-white/[0.08] bg-white/[0.025] p-5 sm:p-6';
const editableFields = ['nickname', 'name', 'bio', 'currentGoal', 'phoneNumber', 'phoneVisibility', 'messagePolicy', 'isPublic', 'interests', 'socials'] as const;

function ProfileContent() {
  const navigate = useNavigate();
  const { search } = useLocation();
  const { nickname } = useParams();
  const user = useAuthStore(s => s.user)!;
  const updateProfile = useAuthStore(s => s.updateProfile);
  const history = useTimerStore(s => s.history);
  const dailyGoal = useTimerStore(s => s.dailyGoalMinutes);
  const [profile, setProfile] = useState<Partial<Profile>>(user.profile);
  const [message, setMessage] = useState('');
  const [messageError, setMessageError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(() => new URLSearchParams(search).get('view') === 'settings');
  const [avatar, setAvatar] = useState<File | null>(null);
  const [preview, setPreview] = useState('');
  const [loadedNickname, setLoadedNickname] = useState<string | undefined>();
  const own = !nickname || nickname === user.profile.nickname;
  const isTeacher = (own ? user.role : profile.role) === 'TEACHER';

  useEffect(() => {
    let alive = true;
    if (!own) void api<Partial<Profile>>(`/profiles/${nickname}/`).then(result => {
      if (alive) { setProfile(result); setLoadedNickname(nickname); }
    }).catch(error => { if (alive) { setMessage(error.message); setMessageError(true); } });
    return () => { alive = false; };
  }, [nickname, own]);
  useEffect(() => {
    return () => { if (preview) URL.revokeObjectURL(preview); };
  }, [preview]);

  const save = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true); setMessage(''); setMessageError(false);
    const form = new FormData();
    for (const key of ['nickname', 'name', 'bio', 'currentGoal', 'phoneNumber'] as const) form.append(key, String(profile[key] ?? ''));
    form.append('phoneVisibility', profile.phoneVisibility ?? 'nobody');
    form.append('messagePolicy', profile.messagePolicy === 'contacts' ? 'contacts' : 'requests');
    form.append('isPublic', String(profile.isPublic));
    form.append('onboardingComplete', 'true');
    form.append('interests', JSON.stringify((profile.interests ?? []).map(value => value.trim()).filter(Boolean)));
    form.append('socials', JSON.stringify(profile.socials ?? {}));
    if (avatar) form.append('avatar', avatar);
    try {
      await updateProfile(form);
      setProfile(useAuthStore.getState().user!.profile);
      setAvatar(null); setPreview(''); setEditing(false); setMessage(t("Your profile is saved."));
      if (!user.profile.onboardingComplete) {
        const destination = pendingChatReturn() || pendingProfileReturn() || (user.role === 'STUDENT' ? learningReturn() : null);
        if (destination) navigate(destination, { replace: true });
      }
    } catch (error) { setMessage(error instanceof Error ? error.message : t("Unable to save")); setMessageError(true); }
    finally { setBusy(false); }
  };
  const cancel = () => { setProfile(user.profile); setAvatar(null); setPreview(''); setEditing(false); setMessage(''); setMessageError(false); };
  const visible = own || profile.isPublic;
  const focusSeconds = own ? history.reduce((sum, session) => sum + session.focusSeconds, 0) : profile.focusSeconds ?? 0;
  const interests = (profile.interests ?? []).map(value => value.trim()).filter(Boolean);
  const avatarUrl = preview || profile.avatar;

  if (!own && loadedNickname !== nickname) return <div className="p-10 text-accent-soft">{message || t("Opening profile…")}</div>;
  if (!own) return <div className="h-full overflow-y-auto"><PublicProfile profile={profile} viewerTeacher={user.role === 'TEACHER'} /></div>;

  return <div className="relative isolate h-full overflow-y-auto bg-[var(--theme-canvas)]">
    <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[560px] theme-ambient profile-ambient" />
    <div className="mx-auto max-w-4xl px-4 py-5 sm:px-8 sm:py-8">
      <div className="mb-5 flex items-center justify-between gap-3">
        <h1 className="text-base font-medium text-zinc-100 sm:text-lg">{editing ? t('Settings') : t('Profile')}</h1>
        {own && <div className="flex shrink-0 rounded-full border border-white/10 bg-white/[0.025] p-1" role="group" aria-label={t('Profile navigation')}>
          <button type="button" disabled={busy} onClick={cancel} aria-pressed={!editing} className={`motion-press rounded-full px-3 py-2 text-xs transition-colors ${!editing ? 'bg-accent-muted text-accent-soft' : 'text-zinc-400'}`}>{t('Profile')}</button>
          <button type="button" disabled={busy} onClick={() => { if (!editing) { setProfile(user.profile); setEditing(true); setMessage(''); } }} aria-pressed={editing} className={`motion-press flex items-center justify-center gap-1.5 rounded-full px-3 py-2 text-xs transition-colors ${editing ? 'bg-accent-muted text-accent-soft' : 'text-zinc-400'}`}><Settings2 size={14} />{t('Settings')}</button>
        </div>}
      </div>

      {!editing && <ProfileHero profile={{ ...profile, role: user.role, avatar: avatarUrl }} actionsClassName="grid grid-cols-[auto_minmax(0,1fr)] items-stretch gap-2 sm:flex sm:gap-2.5" actions={<>
        <ProfileShareActions profile={profile} className="self-stretch" />
        <Link to={isTeacher ? '/teacher' : '/app/timer'} className="inline-flex min-h-12 min-w-0 items-center justify-center gap-1 rounded-xl bg-accent px-2 py-2 text-center text-xs font-medium leading-4 text-accent-foreground transition hover:brightness-110 sm:gap-2 sm:px-4"><span className="[text-wrap:balance]">{isTeacher ? t('Teacher workspace') : t('Make time for your goal')}</span><ArrowUpRight size={15} className="shrink-0" /></Link>
      </>} />}

      {own && !editing && !user.profile.onboardingComplete && <button onClick={() => setEditing(true)} className="mt-4 flex w-full items-center justify-between gap-3 rounded-xl border border-accent bg-accent-muted px-4 py-3 text-left text-sm text-accent-soft">{t('Complete your profile')}<ArrowUpRight size={16} /></button>}

      {message && <p role={messageError ? 'alert' : 'status'} className={`mt-5 rounded-2xl border p-4 text-sm ${messageError ? 'border-rose-400/20 bg-rose-400/[0.06] text-rose-200' : 'border-[var(--accent-border)] bg-accent-muted text-accent-soft'}`}>{message}</p>}

      {visible && !editing && <>
        {!isTeacher && <div className="mt-4 grid grid-cols-3 gap-2 sm:gap-3">
          {[{ icon: Clock3, label: t("Focus Time"), value: formatNumber(focusSeconds / 3600, { minimumFractionDigits: 1, maximumFractionDigits: 1 }), unit: t("hoursShort") }, ...(own ? [{ icon: Trophy, label: t("Sessions"), value: String(history.length), unit: t("All time") }, { icon: Target, label: t("Daily goal"), value: formatNumber(dailyGoal / 60), unit: t("hoursShort") }] : [])].map(({ icon: Icon, label, value, unit }) => <article key={label} className="group rounded-2xl border border-white/[0.08] bg-white/[0.025] min-w-0 p-3 sm:p-5 transition-shadow duration-200 hover:shadow-[0_8px_32px_var(--accent-muted)] motion-reduce:transform-none"><p className="flex flex-col gap-2 text-[11px] leading-4 text-accent-soft sm:flex-row sm:items-center"><Icon size={15} className="shrink-0" />{label}</p><p className="mt-3 text-2xl font-medium tracking-tight text-white">{value}<span className="mt-1 block text-[11px] font-normal leading-4 tracking-normal text-zinc-400">{unit}</span></p></article>)}
        </div>}
        <div className="mt-5 grid gap-5 lg:grid-cols-[1.1fr_0.9fr]">
          <div className={panel}><h2 className="text-base font-medium text-accent-soft">{t("A little about me")}</h2><p className="mt-3 whitespace-pre-wrap break-words text-sm leading-6 text-zinc-400">{profile.bio || (own ? t("Your story belongs here. Add a few words about who you are and what makes you curious.") : t("Still writing their story."))}</p><div className="mt-6 flex flex-wrap gap-2">{interests.map((interest, index) => <span key={`${interest}-${index}`} className="max-w-full break-words rounded-full border border-[var(--accent-border)] bg-accent-muted px-3 py-1.5 text-xs text-accent-soft">{interest}</span>)}</div></div>
          <div className="relative overflow-hidden rounded-2xl border border-[var(--accent-border)] bg-accent-muted p-5 sm:p-6"><Target size={100} aria-hidden className="absolute -right-5 -top-4 text-accent opacity-10" /><p className="flex items-center gap-2 text-[10px] uppercase tracking-[0.2em] text-accent-soft"><Sparkles size={13} />{isTeacher ? t("Teaching intention") : t("My north star")}</p><h2 className="relative mt-3 break-words text-xl font-medium leading-snug tracking-tight text-zinc-100">{profile.currentGoal || t("Every great chapter starts with a small intention.")}</h2><p className="mt-5 text-xs leading-6 text-accent-soft opacity-80">{profile.currentGoal ? t("One focused moment at a time.") : own ? t("Set your current goal in Edit profile.") : t("A new goal is taking shape.")}</p></div>
        </div>
        {Object.keys(profile.socials ?? {}).length > 0 && <div className="mt-5 flex flex-wrap gap-3">{Object.entries(profile.socials ?? {}).map(([label, url]) => <a key={label} href={url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.025] px-4 py-2.5 text-xs capitalize text-zinc-400 transition-all duration-300 hover:border-accent hover:bg-accent-muted hover:text-accent-soft"><Globe size={13} />{t(`social.${label}` as TranslationKey)}<ArrowUpRight size={12} /></a>)}</div>}
      </>}

      {own && editing && <div className="space-y-5 motion-safe:animate-in">
      <AppUpdateSettings />
      <ThemeSettings />
      <form onSubmit={save} className={panel} data-app-unsaved={busy || !!avatar || editableFields.some(field => JSON.stringify(profile[field]) !== JSON.stringify(user.profile[field]))}>
        <div className="mb-7 flex items-center justify-between"><div><p className="text-[10px] uppercase tracking-[0.2em] text-accent-soft">{t("Make yourself at home")}</p><h2 className="mt-2 text-xl font-medium text-white">{user.profile.onboardingComplete ? t("Edit your profile") : t("Your first chapter")}</h2></div><button type="button" disabled={busy} onClick={cancel} aria-label={t("Close profile editor")} className="rounded-full p-2 text-zinc-500 transition hover:bg-white/5 hover:text-white"><X size={18} /></button></div>
        <div className="grid gap-5 sm:grid-cols-2">
          <label className="sm:col-span-2"><span className="flex items-center gap-2 text-xs text-zinc-400"><Camera size={14} className="text-accent-soft" />{t("Avatar · JPG/PNG/WebP, up to 2 MB")}</span><input type="file" accept="image/png,image/jpeg,image/webp" onChange={e => { const file = e.target.files?.[0]; if (file && file.size > 2 * 1024 * 1024) { setMessage(t("Choose an avatar smaller than 2 MB.")); setMessageError(true); setAvatar(null); setPreview(''); e.target.value = ''; return; } setAvatar(file ?? null); setPreview(file ? URL.createObjectURL(file) : ''); }} className={`${input} file:mr-4 file:rounded-lg file:border-0 file:bg-accent-muted file:px-3 file:py-1 file:text-xs file:text-accent-soft`} /></label>
          {(['nickname', 'name'] as const).map(key => <label key={key} className="text-xs capitalize text-zinc-400">{t(key)}<input required maxLength={key === 'nickname' ? 40 : 100} value={profile[key] ?? ''} onChange={e => setProfile({ ...profile, [key]: e.target.value })} className={input} /></label>)}
          <label className="text-xs text-zinc-400">{t('profile.phone')}<input type="tel" autoComplete="tel" inputMode="tel" maxLength={40} value={profile.phoneNumber ?? ''} onChange={event => setProfile({ ...profile, phoneNumber: event.target.value })} placeholder="+998 90 123 45 67" className={input} /><span className="mt-2 block text-[11px] leading-5 text-zinc-500">{t('profile.phoneHint')}</span></label>
          <label className="text-xs text-zinc-400">{t('profile.phoneVisibility')}<select value={profile.phoneVisibility ?? 'nobody'} onChange={event => setProfile({ ...profile, phoneVisibility: event.target.value as Profile['phoneVisibility'] })} className={input}><option value="nobody">{t('profile.onlyMe')}</option><option value="contacts">{t('contacts.title')}</option><option value="everyone">{t('profile.everyone')}</option></select></label>
          <label className="text-xs text-zinc-400 sm:col-span-2">{t('profile.messagePolicy')}<select value={profile.messagePolicy === 'contacts' ? 'contacts' : 'requests'} onChange={event => setProfile({ ...profile, messagePolicy: event.target.value as Profile['messagePolicy'] })} className={input}><option value="requests">{t('messengerSettings.contactsRequests')}</option><option value="contacts">{t('profile.contactMessages')}</option></select><span className="mt-2 block text-[11px] leading-5 text-zinc-500">{t('messengerSettings.requestHint')}</span></label>
          <label className="text-xs text-zinc-400 sm:col-span-2">{isTeacher ? t("Teaching goal") : t("Current goal")}<input maxLength={240} value={profile.currentGoal ?? ''} onChange={e => setProfile({ ...profile, currentGoal: e.target.value })} className={input} placeholder={t("What are you working towards?")} /></label>
          <label className="text-xs text-zinc-400 sm:col-span-2">{t("Bio")}<textarea maxLength={1000} rows={3} value={profile.bio ?? ''} onChange={e => setProfile({ ...profile, bio: e.target.value })} className={input} placeholder={t("A few words that feel like you…")} /></label>
          <label className="text-xs text-zinc-400 sm:col-span-2">{isTeacher ? t("Teaching subjects") : t("Interests")} · {t('interestsHint')}<input value={(profile.interests ?? []).join(',')} onChange={e => setProfile({ ...profile, interests: e.target.value.split(',') })} className={input} placeholder={t("Programming, Languages, Design")} /></label>
          {['website', 'telegram', 'instagram', 'github', 'linkedin'].map(key => <label key={key} className="text-xs capitalize text-zinc-400">{t(`social.${key}` as TranslationKey)}<input type="url" placeholder="https://…" value={profile.socials?.[key] ?? ''} onChange={e => { const socials = { ...profile.socials }; if (e.target.value) socials[key] = e.target.value; else delete socials[key]; setProfile({ ...profile, socials }); }} className={input} /></label>)}
        </div>
        <label className="mt-7 flex cursor-pointer items-center justify-between gap-4 rounded-2xl border border-[var(--accent-border)] bg-accent-muted p-4"><span><span className="block text-sm text-zinc-200">{t("Public profile")}</span><span className="mt-1 block text-xs text-zinc-500">{t("When private, only your nickname is visible. Notes stay private.")}</span></span><input type="checkbox" checked={profile.isPublic ?? false} onChange={e => setProfile({ ...profile, isPublic: e.target.checked })} className="h-5 w-5 shrink-0 accent-[var(--accent)]" /></label>
        <div className="mt-7 flex items-center gap-3"><button disabled={busy} className="flex items-center gap-2 rounded-full bg-accent px-6 py-3 text-sm font-medium text-accent-foreground shadow-[0_0_24px_var(--accent-glow)] transition hover:brightness-110 disabled:opacity-50"><Check size={16} />{busy ? t("Saving…") : t("Save my profile")}</button><button type="button" disabled={busy} onClick={cancel} className="rounded-full px-4 py-3 text-sm text-zinc-500 transition hover:text-zinc-200">{t("Cancel")}</button></div>
      </form>
      <AccountActions />
      </div>}
    </div>
  </div>;
}

export default function ProfilePage() {
  const { nickname } = useParams();
  const userId = useAuthStore(s => s.user?.id);
  return <ProfileContent key={nickname ?? userId} />;
}
