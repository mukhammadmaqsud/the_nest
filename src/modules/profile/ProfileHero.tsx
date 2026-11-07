import type { ReactNode } from 'react';
import { LockKeyhole, ShieldCheck } from 'lucide-react';
import { t } from '@/i18n';
import type { Profile } from '@/store/useAuthStore';
import RoleBadge from '@/components/ui/RoleBadge';
import ProfileAvatar from './ProfileAvatar';

export default function ProfileHero({ profile, conceal = false, actions, actionsClassName, headingLevel = 1 }: { profile: Partial<Profile>; conceal?: boolean; actions?: ReactNode; actionsClassName?: string; headingLevel?: 1 | 2 }) {
  const privateAccount = profile.isPublic === false;
  const Heading = headingLevel === 2 ? 'h2' : 'h1';
  return <section className="profile-hero overflow-hidden rounded-3xl border border-white/[0.08] bg-[#131318] shadow-[0_18px_65px_#0002] sm:rounded-[28px]">
    <div aria-hidden="true" className="relative h-24 overflow-hidden border-b border-white/[0.035] bg-[radial-gradient(ellipse_at_15%_0%,var(--accent-muted),transparent_70%),linear-gradient(120deg,#251b23,#19191f_65%,#18191d)] sm:h-36">
      <div className="absolute -right-8 -top-28 h-80 w-80 rotate-[25deg] rounded-[64px] border border-white/[0.07]" /><div className="absolute right-24 -top-16 h-60 w-60 rotate-[25deg] rounded-[48px] border border-white/[0.045]" /><div className="absolute bottom-0 left-0 h-px w-2/3 bg-gradient-to-r from-[var(--accent-border)] to-transparent" />
    </div>
    <div className="relative px-4 pb-5 sm:px-7 sm:pb-7">
      <div className="flex items-end justify-between gap-3">
        {conceal ? <span className="relative -mt-10 inline-flex h-20 w-20 shrink-0 items-center justify-center rounded-[24px] border-4 border-[#131318] bg-zinc-800 text-zinc-400 sm:-mt-12 sm:h-28 sm:w-28 sm:rounded-[30px] sm:border-[6px]"><LockKeyhole size={28} /></span> : <ProfileAvatar url={profile.avatar} name={profile.name} className="relative -mt-10 h-20 w-20 rounded-[24px] border-4 border-[#131318] text-3xl font-medium sm:-mt-12 sm:h-28 sm:w-28 sm:rounded-[30px] sm:border-[6px] sm:text-4xl" />}
        <span className="mb-1 inline-flex shrink-0 items-center gap-1.5 rounded-full border border-white/[0.065] bg-white/[0.025] px-2.5 py-1.5 text-[10px] text-zinc-400 sm:mb-2">{privateAccount ? <LockKeyhole size={12} /> : <ShieldCheck size={12} />}{t(privateAccount ? 'chat.privateAccount' : 'Public profile')}</span>
      </div>
      <div className="mt-4 min-w-0 sm:mt-5">
        <Heading className="break-words text-[25px] font-semibold leading-tight tracking-[-.035em] text-zinc-50 [overflow-wrap:anywhere] sm:text-4xl">{conceal ? `@${profile.nickname}` : profile.name || `@${profile.nickname}`}</Heading>
        {!conceal && <div className="mt-2 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2"><p className="min-w-0 break-all text-xs text-zinc-400 [user-select:text] sm:text-sm">@{profile.nickname}</p><RoleBadge role={profile.role ?? null} /></div>}
      </div>
      {actions && <div className={`profile-hero-actions mt-5 ${actionsClassName ?? 'flex flex-wrap items-stretch gap-2.5'}`}>{actions}</div>}
    </div>
  </section>;
}
