import { useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '@/lib/api';
import { useAuthStore, type Profile } from '@/store/useAuthStore';
import { useTimerStore } from '@/store/useTimerStore';

export default function ProfilePage() {
  const { nickname } = useParams();
  const user = useAuthStore(s => s.user)!;
  const updateProfile = useAuthStore(s => s.updateProfile);
  const [profile, setProfile] = useState<Partial<Profile>>(user.profile);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [avatar, setAvatar] = useState<File | null>(null);
  const history = useTimerStore(s => s.history);
  const own = !nickname || nickname === user.profile.nickname;
  const isTeacher = (own ? user.role : profile.role) === 'TEACHER';
  useEffect(() => {
    if (!own) void api<Partial<Profile>>(`/profiles/${nickname}/`).then(setProfile).catch(error => setMessage(error.message));
  }, [nickname, own]);
  const save = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true); setMessage('');
    const form = new FormData();
    for (const key of ['nickname', 'name', 'bio', 'currentGoal'] as const) form.append(key, String(profile[key] ?? ''));
    form.append('isPublic', String(profile.isPublic));
    form.append('onboardingComplete', 'true');
    form.append('interests', JSON.stringify((profile.interests ?? []).map(value => value.trim()).filter(Boolean)));
    form.append('socials', JSON.stringify(profile.socials ?? {}));
    if (avatar) form.append('avatar', avatar);
    try { await updateProfile(form); setProfile(useAuthStore.getState().user!.profile); setAvatar(null); setMessage('Profile saved.'); } catch (error) { setMessage(error instanceof Error ? error.message : 'Unable to save'); }
    finally { setBusy(false); }
  };
  const field = 'mt-2 w-full rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 text-sm text-zinc-200 outline-none transition focus:border-accent';
  const focusSeconds = own ? history.reduce((sum, s) => sum + s.focusSeconds, 0) : profile.focusSeconds ?? 0;
  return <div className="h-full overflow-y-auto bg-[#09090b] px-6 py-10 md:px-12">
    <div className="max-w-3xl">
      <p className="text-xs uppercase tracking-[0.25em] text-accent-soft">Your space in The Nest</p>
      <h1 className="mt-3 text-4xl font-medium text-white">{own ? isTeacher ? 'Ustoz profili' : 'O‘quvchi profili' : `@${profile.nickname ?? nickname}`}</h1>
      {message && <p role="status" className="mt-4 rounded-xl bg-accent-muted p-4 text-sm text-accent-soft">{message}</p>}
      {!own && !profile.isPublic ? <p className="mt-8 text-zinc-500">This profile is private.</p> : <>
        <div className="mt-8 flex items-center gap-5">
          {profile.avatar ? <img src={profile.avatar} alt="Profile avatar" className="h-20 w-20 rounded-2xl object-cover" /> : <span className="flex h-20 w-20 items-center justify-center rounded-2xl bg-accent-muted text-3xl text-accent-soft">{profile.name?.slice(0, 1)}</span>}
          <div><h2 className="text-xl text-zinc-200">{profile.name}</h2><p className="mt-1 text-sm text-zinc-500">@{profile.nickname}</p><p className="mt-2 text-xs text-accent-soft">{isTeacher ? 'Ustoz · Teaching workspace' : `${(focusSeconds / 3600).toFixed(1)} hours of focused study`}</p></div>
        </div>
        {own ? <form onSubmit={save} className="mt-8 space-y-5">
          {!user.profile.onboardingComplete && <p className="text-sm text-zinc-500">Complete your profile to make this space yours.</p>}
          <label className="block text-xs text-zinc-500">Avatar · JPG/PNG, up to 2 MB<input type="file" accept="image/png,image/jpeg,image/webp" onChange={e => setAvatar(e.target.files?.[0] ?? null)} className={field} /></label>
          {(['nickname', 'name', 'currentGoal'] as const).map(key => <label key={key} className="block text-xs capitalize text-zinc-500">{key === 'currentGoal' ? (isTeacher ? 'Teaching goal' : 'Current goal') : key}<input required={key !== 'currentGoal'} maxLength={key === 'nickname' ? 40 : key === 'name' ? 100 : 240} value={profile[key] ?? ''} onChange={e => setProfile({ ...profile, [key]: e.target.value })} className={field} /></label>)}
          <label className="block text-xs text-zinc-500">Bio<textarea maxLength={1000} value={profile.bio ?? ''} onChange={e => setProfile({ ...profile, bio: e.target.value })} className={field} rows={4} /></label>
          <label className="block text-xs text-zinc-500">{isTeacher ? 'Teaching subjects' : 'Interests'} · separate with commas<input value={(profile.interests ?? []).join(',')} onChange={e => setProfile({ ...profile, interests: e.target.value.split(',') })} className={field} placeholder="Mathematics, Programming, Languages" /></label>
          <div className="grid gap-4 sm:grid-cols-2">{['website', 'telegram', 'instagram', 'github', 'linkedin'].map(key => <label key={key} className="block text-xs capitalize text-zinc-500">{key}<input type="url" placeholder="https://…" value={profile.socials?.[key] ?? ''} onChange={e => { const socials = { ...profile.socials }; if (e.target.value) socials[key] = e.target.value; else delete socials[key]; setProfile({ ...profile, socials }); }} className={field} /></label>)}</div>
          <label className="flex items-center gap-3 text-sm text-zinc-400"><input type="checkbox" checked={profile.isPublic ?? false} onChange={e => setProfile({ ...profile, isPublic: e.target.checked })} />Allow members to see my profile details</label>
          <p className="text-xs text-zinc-600">When private, only your nickname is visible. Your notes are always private.</p>
          <div className="flex gap-3"><button disabled={busy} className="rounded-xl bg-accent px-6 py-3 text-sm font-medium text-white disabled:opacity-50">{busy ? 'Saving…' : 'Save profile'}</button><Link to={isTeacher ? '/teacher' : '/timer'} className="rounded-xl border border-white/10 px-6 py-3 text-sm text-zinc-400">{isTeacher ? 'Teacher workspace' : 'Start studying'}</Link></div>
          <p className="text-xs text-zinc-500">Profile address: {isTeacher ? '/teacher/u/' : '/u/'}{user.profile.nickname}</p>
        </form> : <div className="mt-8 space-y-5 text-sm text-zinc-400"><p>{profile.bio}</p><p>Current goal: {profile.currentGoal}</p><p>{profile.interests?.join(' · ')}</p>{Object.entries(profile.socials ?? {}).map(([name, url]) => <a key={name} href={url} target="_blank" rel="noopener noreferrer" className="mr-4 text-accent-soft">{name}</a>)}</div>}
      </>}
    </div>
  </div>;
}
