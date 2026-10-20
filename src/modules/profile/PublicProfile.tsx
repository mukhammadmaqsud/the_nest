import { ArrowLeft, ArrowUpRight, Clock3, Globe, LockKeyhole, MessageCircle, Target, UserRound } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { formatNumber, t, type TranslationKey } from '@/i18n';
import type { Profile } from '@/store/useAuthStore';
import RoleBadge from '@/components/ui/RoleBadge';
import { useOptionalMessenger } from '@/modules/messenger/MessengerContext';
import ProfileAvatar from './ProfileAvatar';

export default function PublicProfile({ profile, viewerTeacher }: { profile: Partial<Profile>; viewerTeacher: boolean }) {
  const navigate = useNavigate();
  const chat = useOptionalMessenger();
  const teacher = profile.role === 'TEACHER';
  const privateAccount = profile.isPublic === false;
  const interests = (profile.interests ?? []).filter(value => value.trim());
  return <div className="h-full overflow-y-auto bg-[var(--theme-canvas)]">
    <main className="mx-auto max-w-3xl px-4 py-6 sm:px-8 sm:py-9">
      <button className="mb-6 flex items-center gap-2 text-sm text-zinc-400 transition-colors hover:text-white" onClick={() => navigate(-1)}><ArrowLeft size={17} />{t('chat.back')}</button>
      <section className="overflow-hidden rounded-3xl border border-white/[0.08] bg-[#121216]">
        <div aria-hidden="true" className="relative h-24 overflow-hidden bg-gradient-to-br from-zinc-800/60 via-[#19191e] to-[#141418] sm:h-28"><div className="absolute -right-8 -top-32 h-64 w-64 rotate-12 rounded-[56px] border border-white/[0.06]" /><div className="absolute right-16 top-8 h-32 w-32 rotate-12 rounded-[32px] border border-white/[0.04]" /></div>
        <div className="px-5 pb-6 sm:px-7 sm:pb-7">
          {privateAccount ? <span className="relative -mt-10 inline-flex h-20 w-20 items-center justify-center rounded-[25px] border-[5px] border-[#121216] bg-zinc-800 text-zinc-400"><LockKeyhole size={27} /></span> : <ProfileAvatar url={profile.avatar} name={profile.name} className="relative -mt-10 h-20 w-20 rounded-[25px] border-[5px] border-[#121216] text-3xl font-medium sm:h-24 sm:w-24" />}
          <div className="mt-4 flex flex-wrap items-end justify-between gap-5">
            <div className="min-w-0">{privateAccount ? <span className="text-xs text-zinc-500">{t('chat.privateAccount')}</span> : <RoleBadge role={teacher ? 'TEACHER' : 'STUDENT'} />}<h1 className="mt-2 break-words text-2xl font-semibold tracking-tight text-zinc-100 sm:text-3xl">{privateAccount ? `@${profile.nickname}` : profile.name}</h1>{!privateAccount && <p className="mt-2 break-all text-sm text-zinc-500">@{profile.nickname}</p>}</div>
            {profile.id && <button className="flex items-center gap-2 rounded-xl bg-accent px-5 py-3 text-sm font-medium text-accent-foreground transition hover:brightness-110" onClick={() => { navigate(viewerTeacher ? '/teacher/messenger' : '/app/messenger'); void chat?.open(profile.id!); }}><MessageCircle size={17} />{t(privateAccount ? 'chat.requestConversation' : 'profile.message')}</button>}
          </div>
        </div>
      </section>
      {privateAccount ? <div className="mt-5 rounded-2xl border border-white/[0.07] px-5 py-6 text-sm leading-7 text-zinc-500">{t('chat.privateRequestHint')}</div> : <div className="mt-4 grid items-start gap-4 sm:grid-cols-[1.35fr_1fr]">
        <section className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-5 sm:p-6"><h2 className="flex items-center gap-2 text-sm font-medium text-zinc-200"><UserRound size={16} className="text-zinc-500" />{t('A little about me')}</h2><p className="mt-4 whitespace-pre-wrap break-words text-sm leading-7 text-zinc-400 [user-select:text]">{profile.bio || t('profile.noBio')}</p>{interests.length > 0 && <div className="mt-5 flex flex-wrap gap-2">{interests.map((interest, index) => <span key={index} className="max-w-full break-words rounded-lg border border-white/[0.06] bg-white/[0.025] px-2.5 py-1.5 text-xs text-zinc-400">{interest}</span>)}</div>}</section>
        <div className="space-y-4">
          {profile.currentGoal && <section className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-5"><h2 className="flex items-center gap-2 text-xs font-medium text-zinc-500"><Target size={15} />{t(teacher ? 'Teaching goal' : 'Current goal')}</h2><p className="mt-3 break-words text-sm leading-6 text-zinc-200">{profile.currentGoal}</p></section>}
          {!teacher && <section className="flex items-center gap-3 rounded-2xl border border-white/[0.07] bg-white/[0.02] p-5"><span className="rounded-xl bg-white/[0.04] p-3 text-zinc-400"><Clock3 size={19} /></span><div><p className="text-xs text-zinc-500">{t('Focus Time')}</p><p className="mt-1 text-lg font-medium text-zinc-200">{formatNumber((profile.focusSeconds ?? 0) / 3600, { maximumFractionDigits: 1 })}<span className="ml-1.5 text-xs font-normal text-zinc-500">{t('hoursShort')}</span></p></div></section>}
          {Object.keys(profile.socials ?? {}).length > 0 && <section className="overflow-hidden rounded-2xl border border-white/[0.07] bg-white/[0.02] p-2">{Object.entries(profile.socials ?? {}).map(([label, url]) => <a key={label} href={url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 rounded-xl p-3 text-sm text-zinc-400 transition hover:bg-white/[0.03] hover:text-white"><Globe size={16} /><span className="flex-1">{t(`social.${label}` as TranslationKey)}</span><ArrowUpRight size={14} /></a>)}</section>}
        </div>
      </div>}
    </main>
  </div>;
}
