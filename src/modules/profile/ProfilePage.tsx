import { t, formatNumber, type TranslationKey } from '@/i18n';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowUpRight, Camera, Check, Clock3, Feather, Globe, LockKeyhole, Pencil, Sparkles, Target, Trophy, X } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuthStore, type Profile } from '@/store/useAuthStore';
import { useTimerStore } from '@/store/useTimerStore';
import MobileAccountActions from './MobileAccountActions';

const input = 'mt-2 w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-sm text-zinc-200 outline-none transition-all duration-300 placeholder:text-zinc-600 focus:border-accent focus:shadow-[0_0_0_3px_var(--accent-muted)]';
const panel = 'rounded-3xl border border-white/[0.08] bg-white/[0.025] p-6 sm:p-8';

function ProfileContent() {
  const { nickname } = useParams();
  const user = useAuthStore(s => s.user)!;
  const updateProfile = useAuthStore(s => s.updateProfile);
  const history = useTimerStore(s => s.history);
  const dailyGoal = useTimerStore(s => s.dailyGoalMinutes);
  const [profile, setProfile] = useState<Partial<Profile>>(user.profile);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(!user.profile.onboardingComplete);
  const [avatar, setAvatar] = useState<File | null>(null);
  const [preview, setPreview] = useState('');
  const [loadedNickname, setLoadedNickname] = useState<string | undefined>();
  const own = !nickname || nickname === user.profile.nickname;
  const isTeacher = (own ? user.role : profile.role) === 'TEACHER';

  useEffect(() => {
    let alive = true;
    if (!own) void api<Partial<Profile>>(`/profiles/${nickname}/`).then(result => {
      if (alive) { setProfile(result); setLoadedNickname(nickname); }
    }).catch(error => { if (alive) setMessage(error.message); });
    return () => { alive = false; };
  }, [nickname, own]);
  useEffect(() => {
    return () => { if (preview) URL.revokeObjectURL(preview); };
  }, [preview]);

  const save = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true); setMessage('');
    const form = new FormData();
    for (const key of ['nickname', 'name', 'bio', 'currentGoal'] as const) form.append(key, String(profile[key] ?? ''));
    form.append('isPublic', String(profile.isPublic));
    form.append('onboardingComplete', 'true');
    form.append('interests', JSON.stringify((profile.interests ?? []).map(value => value.trim()).filter(Boolean)));
    form.append('socials', JSON.stringify(profile.socials ?? {}));
    if (avatar) form.append('avatar', avatar);
    try {
      await updateProfile(form);
      setProfile(useAuthStore.getState().user!.profile);
      setAvatar(null); setPreview(''); setEditing(false); setMessage(t("Your profile is saved."));
    } catch (error) { setMessage(error instanceof Error ? error.message : t("Unable to save")); }
    finally { setBusy(false); }
  };
  const cancel = () => { setProfile(user.profile); setAvatar(null); setPreview(''); setEditing(false); setMessage(''); };
  const visible = own || profile.isPublic;
  const focusSeconds = own ? history.reduce((sum, session) => sum + session.focusSeconds, 0) : profile.focusSeconds ?? 0;
  const interests = (profile.interests ?? []).map(value => value.trim()).filter(Boolean);
  const avatarUrl = preview || profile.avatar;

  if (!own && loadedNickname !== nickname) return <div className="p-10 text-accent-soft">{message || t("Opening profile…")}</div>;

  return <div className="relative isolate h-full overflow-y-auto bg-[#09090c] motion-safe:animate-in">
    <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[560px] bg-[radial-gradient(ellipse_at_65%_0%,var(--accent-muted),transparent_70%)]" />
    <div className="mx-auto max-w-6xl px-5 py-8 sm:px-10 sm:py-12">
      <div className="mb-7 flex items-center justify-between">
        <p className="flex items-center gap-2 text-[10px] uppercase tracking-[0.25em] text-accent-soft"><Feather size={14} /> {t("A space that is yours")}</p>
        {own && !editing && <button onClick={() => setEditing(true)} className="flex items-center gap-2 rounded-full border border-accent bg-accent-muted px-4 py-2.5 text-xs font-medium text-accent-soft transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_0_24px_var(--accent-glow)] motion-reduce:transform-none"><Pencil size={13} />{t("Edit profile")}</button>}
      </div>

      <section className="relative overflow-hidden rounded-[2rem] border border-[var(--accent-border)] bg-[#111115] shadow-[0_16px_80px_rgba(0,0,0,0.25)]">
        <div className="relative h-36 overflow-hidden bg-[linear-gradient(110deg,var(--accent-muted),color-mix(in_srgb,var(--accent)_28%,#111115),var(--accent-muted))] sm:h-44">
          <div className="absolute -right-10 -top-28 h-96 w-96 rounded-full border border-white/15" /><div className="absolute right-16 -top-16 h-72 w-72 rounded-full border border-white/10" />
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_10%_0%,transparent,rgba(0,0,0,0.4))]" />
          <p className="absolute bottom-5 right-6 flex items-center gap-2 text-[10px] uppercase tracking-[0.3em] text-white/60"><Sparkles size={13} />{visible ? t("Small steps. A bigger story.") : t("A private space.")}</p>
        </div>
        <div className="relative px-6 pb-8 sm:px-9">
          {visible && <div className="-mt-12 flex h-24 w-24 items-center justify-center overflow-hidden rounded-[1.75rem] border-[5px] border-[#111115] bg-accent-muted text-4xl font-medium text-accent-soft shadow-[0_0_30px_var(--accent-glow)] sm:-mt-14 sm:h-28 sm:w-28">{avatarUrl ? <img src={avatarUrl} alt={t('Profile avatar')} className="h-full w-full object-cover" /> : profile.name?.slice(0, 1).toUpperCase()}</div>}
          <div className="mt-5 flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
            <div><p className="mb-2 text-xs text-accent-soft">@{profile.nickname ?? nickname}</p>{visible && <h1 className="text-3xl font-medium tracking-tight text-white sm:text-4xl">{profile.name || t("Your next chapter")}</h1>}<p className="mt-3 flex items-center gap-2 text-xs text-zinc-500">{visible ? <><span className="h-1.5 w-1.5 rounded-full bg-accent" />{isTeacher ? t("Ustoz · Sharing knowledge") : t("O‘quvchi · Building a brighter future")}</> : <><LockKeyhole size={13} />{t("This profile is private.")}</>}</p></div>
            {own && <Link to={isTeacher ? '/teacher' : '/timer'} className="flex w-fit items-center gap-2 rounded-full bg-accent px-5 py-3 text-xs font-semibold text-accent-foreground shadow-[0_0_24px_var(--accent-glow)] transition-all duration-300 hover:-translate-y-0.5 hover:brightness-110 motion-reduce:transform-none">{isTeacher ? t("Teacher workspace") : t("Make time for your goal")}<ArrowUpRight size={15} /></Link>}
          </div>
        </div>
      </section>

      {message && <p role="status" className="mt-5 rounded-2xl border border-[var(--accent-border)] bg-accent-muted p-4 text-sm text-accent-soft">{message}</p>}

      {visible && <>
        {!isTeacher && <div className="mt-5 grid gap-3 sm:grid-cols-3">
          {[{ icon: Clock3, label: t("Time well spent"), value: formatNumber(focusSeconds / 3600, { minimumFractionDigits: 1, maximumFractionDigits: 1 }), unit: t("hours of focus") }, ...(own ? [{ icon: Trophy, label: t("Promises kept"), value: String(history.length), unit: t("completed sessions") }, { icon: Target, label: t("Your daily intention"), value: formatNumber(dailyGoal / 60), unit: t("hours a day") }] : [])].map(({ icon: Icon, label, value, unit }) => <article key={label} className="group rounded-2xl border border-[var(--accent-border)] bg-[linear-gradient(135deg,var(--accent-muted),rgba(255,255,255,0.015))] p-6 transition-all duration-500 hover:-translate-y-1 hover:shadow-[0_8px_32px_var(--accent-muted)] motion-reduce:transform-none"><p className="flex items-center gap-2 text-xs text-accent-soft"><Icon size={15} />{label}</p><p className="mt-4 text-3xl font-medium tracking-tight text-white">{value}<span className="ml-2 text-xs font-normal tracking-normal text-zinc-500">{unit}</span></p></article>)}
        </div>}
        <div className="mt-5 grid gap-5 lg:grid-cols-[1.1fr_0.9fr]">
          <div className={panel}><p className="text-[10px] uppercase tracking-[0.2em] text-accent-soft">{t("The person behind the progress")}</p><h2 className="mt-3 text-lg font-medium text-zinc-100">{t("A little about me")}</h2><p className="mt-4 whitespace-pre-wrap text-sm leading-7 text-zinc-400">{profile.bio || (own ? t("Your story belongs here. Add a few words about who you are and what makes you curious.") : t("Still writing their story."))}</p><div className="mt-6 flex flex-wrap gap-2">{interests.map((interest, index) => <span key={`${interest}-${index}`} className="rounded-full border border-[var(--accent-border)] bg-accent-muted px-3 py-1.5 text-xs text-accent-soft">{interest}</span>)}</div></div>
          <div className="relative overflow-hidden rounded-3xl border border-[var(--accent-border)] bg-accent-muted p-6 sm:p-8"><Target size={100} aria-hidden className="absolute -right-5 -top-4 text-accent opacity-10" /><p className="flex items-center gap-2 text-[10px] uppercase tracking-[0.2em] text-accent-soft"><Sparkles size={13} />{isTeacher ? t("Teaching intention") : t("My north star")}</p><h2 className="relative mt-6 break-words text-2xl font-medium leading-snug tracking-tight text-zinc-100">{profile.currentGoal || t("Every great chapter starts with a small intention.")}</h2><p className="mt-5 text-xs leading-6 text-accent-soft/80">{profile.currentGoal ? t("One focused moment at a time.") : own ? t("Set your current goal in Edit profile.") : t("A new goal is taking shape.")}</p></div>
        </div>
        {Object.keys(profile.socials ?? {}).length > 0 && <div className="mt-5 flex flex-wrap gap-3">{Object.entries(profile.socials ?? {}).map(([label, url]) => <a key={label} href={url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.025] px-4 py-2.5 text-xs capitalize text-zinc-400 transition-all duration-300 hover:border-accent hover:bg-accent-muted hover:text-accent-soft"><Globe size={13} />{t(`social.${label}` as TranslationKey)}<ArrowUpRight size={12} /></a>)}</div>}
      </>}

      {own && editing && <form onSubmit={save} className={`${panel} mt-8 motion-safe:animate-in`}>
        <div className="mb-7 flex items-center justify-between"><div><p className="text-[10px] uppercase tracking-[0.2em] text-accent-soft">{t("Make yourself at home")}</p><h2 className="mt-2 text-xl font-medium text-white">{user.profile.onboardingComplete ? t("Edit your profile") : t("Your first chapter")}</h2></div><button type="button" onClick={cancel} aria-label={t("Close profile editor")} className="rounded-full p-2 text-zinc-500 transition hover:bg-white/5 hover:text-white"><X size={18} /></button></div>
        <div className="grid gap-5 sm:grid-cols-2">
          <label className="sm:col-span-2"><span className="flex items-center gap-2 text-xs text-zinc-400"><Camera size={14} className="text-accent-soft" />{t("Avatar · JPG/PNG/WebP, up to 2 MB")}</span><input type="file" accept="image/png,image/jpeg,image/webp" onChange={e => { const file = e.target.files?.[0]; if (file && file.size > 2 * 1024 * 1024) { setMessage(t("Choose an avatar smaller than 2 MB.")); e.target.value = ''; return; } setAvatar(file ?? null); setPreview(file ? URL.createObjectURL(file) : ''); }} className={`${input} file:mr-4 file:rounded-lg file:border-0 file:bg-accent-muted file:px-3 file:py-1 file:text-xs file:text-accent-soft`} /></label>
          {(['nickname', 'name'] as const).map(key => <label key={key} className="text-xs capitalize text-zinc-400">{t(key)}<input required maxLength={key === 'nickname' ? 40 : 100} value={profile[key] ?? ''} onChange={e => setProfile({ ...profile, [key]: e.target.value })} className={input} /></label>)}
          <label className="text-xs text-zinc-400 sm:col-span-2">{isTeacher ? t("Teaching goal") : t("Current goal")}<input maxLength={240} value={profile.currentGoal ?? ''} onChange={e => setProfile({ ...profile, currentGoal: e.target.value })} className={input} placeholder={t("What are you working towards?")} /></label>
          <label className="text-xs text-zinc-400 sm:col-span-2">{t("Bio")}<textarea maxLength={1000} rows={3} value={profile.bio ?? ''} onChange={e => setProfile({ ...profile, bio: e.target.value })} className={input} placeholder={t("A few words that feel like you…")} /></label>
          <label className="text-xs text-zinc-400 sm:col-span-2">{isTeacher ? t("Teaching subjects") : t("Interests")} · {t('interestsHint')}<input value={(profile.interests ?? []).join(',')} onChange={e => setProfile({ ...profile, interests: e.target.value.split(',') })} className={input} placeholder={t("Programming, Languages, Design")} /></label>
          {['website', 'telegram', 'instagram', 'github', 'linkedin'].map(key => <label key={key} className="text-xs capitalize text-zinc-400">{t(`social.${key}` as TranslationKey)}<input type="url" placeholder="https://…" value={profile.socials?.[key] ?? ''} onChange={e => { const socials = { ...profile.socials }; if (e.target.value) socials[key] = e.target.value; else delete socials[key]; setProfile({ ...profile, socials }); }} className={input} /></label>)}
        </div>
        <label className="mt-7 flex cursor-pointer items-center justify-between gap-4 rounded-2xl border border-[var(--accent-border)] bg-accent-muted p-4"><span><span className="block text-sm text-zinc-200">{t("Public profile")}</span><span className="mt-1 block text-xs text-zinc-500">{t("When private, only your nickname is visible. Notes stay private.")}</span></span><input type="checkbox" checked={profile.isPublic ?? false} onChange={e => setProfile({ ...profile, isPublic: e.target.checked })} className="h-5 w-5 shrink-0 accent-[var(--accent)]" /></label>
        <div className="mt-7 flex items-center gap-3"><button disabled={busy} className="flex items-center gap-2 rounded-full bg-accent px-6 py-3 text-sm font-medium text-accent-foreground shadow-[0_0_24px_var(--accent-glow)] transition hover:brightness-110 disabled:opacity-50"><Check size={16} />{busy ? t("Saving…") : t("Save my profile")}</button><button type="button" onClick={cancel} className="rounded-full px-4 py-3 text-sm text-zinc-500 transition hover:text-zinc-200">{t("Cancel")}</button></div>
      </form>}
      {own && <MobileAccountActions />}
    </div>
  </div>;
}

export default function ProfilePage() {
  const { nickname } = useParams();
  const userId = useAuthStore(s => s.user?.id);
  return <ProfileContent key={nickname ?? userId} />;
}
