import { ArrowLeft, ArrowUpRight, Clock3, Globe, LockKeyhole, MessageCircle, Phone, Target, UserPlus, UserRound } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useState } from 'react';
import { formatNumber, t, type TranslationKey } from '@/i18n';
import type { Profile } from '@/store/useAuthStore';
import { publicProfileUrl, rememberProfileReturn } from '@/lib/profileSharing';
import { useOptionalMessenger } from '@/modules/messenger/MessengerContext';
import ProfileHero from './ProfileHero';
import ProfileShareActions from './ProfileShareActions';
import { ContactEditor } from '@/modules/messenger/Contacts';
import { profileConversation } from '@/modules/messenger/profileConversation';
import { useProfileRelationship } from '@/modules/messenger/useProfileRelationship';

export default function PublicProfile({ profile, viewerTeacher, authenticated = true }: { profile: Partial<Profile>; viewerTeacher: boolean; authenticated?: boolean }) {
  const navigate = useNavigate();
  const standalone = useLocation().pathname.startsWith('/chat');
  const [contactOpen, setContactOpen] = useState(false);
  const chat = useOptionalMessenger();
  const teacher = profile.role === 'TEACHER';
  const privateAccount = profile.isPublic === false;
  const relationship = useProfileRelationship(profile.id, privateAccount);
  const conversation = profileConversation(privateAccount, relationship, authenticated);
  const interests = (profile.interests ?? []).filter(value => value.trim());
  const link = publicProfileUrl(profile.nickname ?? '');
  const message = () => {
    if (!authenticated) { rememberProfileReturn(profile.nickname ?? ''); navigate('/auth'); return; }
    navigate(standalone ? '/chat' : viewerTeacher ? '/teacher/messenger' : '/app/messenger');
    if (profile.id) void chat?.open(profile.id);
  };
  const panel = 'rounded-2xl border border-white/[0.075] bg-[#121215] p-5 sm:p-6';
  return <div className="bg-[var(--theme-canvas)]">
    <main className="mx-auto max-w-4xl px-4 pb-10 pt-5 sm:px-8 sm:pt-8">
      <button className="mb-6 inline-flex min-h-11 items-center gap-2 text-sm text-zinc-400 transition-colors hover:text-white" onClick={() => { if (window.history.state?.idx > 0) navigate(-1); else navigate(standalone ? '/chat' : authenticated ? viewerTeacher ? '/teacher/messenger' : '/app/messenger' : '/'); }}><ArrowLeft size={17} />{t(authenticated ? 'chat.back' : 'Back to home')}</button>
      <ProfileHero profile={profile} conceal={privateAccount} actions={<>
        {profile.id && <button className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-accent px-5 text-sm font-medium text-accent-foreground transition hover:brightness-110" onClick={message}><MessageCircle size={17} />{t(conversation.label)}</button>}
        <ProfileShareActions profile={profile} />
        {authenticated && profile.id && <button className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/10 px-4 text-xs text-zinc-300" onClick={() => setContactOpen(true)}><UserPlus size={16} />{t('contacts.save')}</button>}
      </>} />
      {privateAccount ? <section className={`${panel} mt-5 flex gap-4`}><span className="mt-1 h-fit rounded-xl bg-white/[0.04] p-3 text-zinc-400"><LockKeyhole size={20} /></span><div><h2 className="text-sm font-medium text-zinc-200">{t('chat.privateAccount')}</h2><p className="mt-2 text-sm leading-7 text-zinc-500">{t(conversation.hint)}</p></div></section> : <div className="mt-5 grid items-start gap-5 lg:grid-cols-[1.25fr_1fr]">
        <div className="space-y-5">
          {profile.phoneNumber && <section className={panel}><h2 className="flex items-center gap-2 text-xs text-zinc-500"><Phone size={15} />{t('profile.phone')}</h2><a href={`tel:${profile.phoneNumber}`} className="mt-3 block text-sm text-zinc-200">{profile.phoneNumber}</a><p className="mt-2 text-[11px] text-zinc-500">{t('profile.phoneUnverified')}</p></section>}
          <section className={panel}><h2 className="flex items-center gap-2 text-sm font-medium text-zinc-200"><UserRound size={17} className="text-accent-soft" />{t('A little about me')}</h2><p className="mt-4 whitespace-pre-wrap break-words text-sm leading-7 text-zinc-400 [user-select:text]">{profile.bio || t('profile.noBio')}</p>{interests.length > 0 && <><h3 className="mt-6 text-xs font-medium text-zinc-500">{t(teacher ? 'Teaching subjects' : 'Interests')}</h3><div className="mt-3 flex flex-wrap gap-2">{interests.map((interest, index) => <span key={index} className="max-w-full break-words rounded-full border border-[var(--accent-border)] bg-accent-muted px-3 py-1.5 text-xs text-accent-soft">{interest}</span>)}</div></>}</section>
          {Object.keys(profile.socials ?? {}).length > 0 && <section className={panel}><h2 className="mb-3 flex items-center gap-2 text-sm font-medium text-zinc-200"><Globe size={17} className="text-accent-soft" />{t('profile.socialLinks')}</h2><div className="space-y-1">{Object.entries(profile.socials ?? {}).map(([label, url]) => <a key={label} href={url} target="_blank" rel="noopener noreferrer" className="flex min-h-11 items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-zinc-400 transition hover:bg-white/[0.035] hover:text-white"><span className="flex-1">{t(`social.${label}` as TranslationKey)}</span><ArrowUpRight size={15} /></a>)}</div></section>}
        </div>
        <div className="space-y-5">
          {profile.currentGoal && <section className="relative overflow-hidden rounded-2xl border border-[var(--accent-border)] bg-[linear-gradient(135deg,var(--accent-muted),#151518)] p-5 sm:p-6"><Target size={100} aria-hidden="true" className="absolute -right-6 -top-6 text-accent-soft opacity-[0.07]" /><h2 className="relative flex items-center gap-2 text-xs font-medium text-accent-soft"><Target size={16} />{t(teacher ? 'Teaching goal' : 'Current goal')}</h2><p className="relative mt-4 break-words text-lg font-medium leading-7 tracking-tight text-zinc-100">{profile.currentGoal}</p></section>}
          {!teacher && <section className={`${panel} flex items-center gap-4`}><span className="rounded-2xl bg-accent-muted p-3 text-accent-soft"><Clock3 size={22} /></span><div><h2 className="text-xs text-zinc-500">{t('Focus Time')}</h2><p className="mt-2 text-2xl font-semibold tracking-tight text-zinc-100">{formatNumber((profile.focusSeconds ?? 0) / 3600, { maximumFractionDigits: 1 })}<span className="ml-2 text-xs font-normal tracking-normal text-zinc-500">{t('hoursShort')}</span></p></div></section>}
          <section className={panel}><h2 className="text-xs font-medium text-zinc-500">{t('profile.link')}</h2><p className="mt-3 break-all text-xs leading-6 text-zinc-400 [user-select:text]">{link.replace(/^https?:\/\//, '')}</p></section>
        </div>
      </div>}
    </main>
    {contactOpen && profile.id && <ContactEditor person={{ id: profile.id, name: profile.name ?? '', username: profile.nickname ?? '', role: profile.role ?? null, isPublic: profile.isPublic, avatar: profile.avatar }} profilePath={`${standalone ? '/chat' : ''}/u/${profile.nickname}`} onClose={() => setContactOpen(false)} />}
  </div>;
}
