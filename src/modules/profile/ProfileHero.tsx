import type { ReactNode } from 'react';
import { LockKeyhole, ShieldCheck } from 'lucide-react';
import { t } from '@/i18n';
import type { Profile } from '@/store/useAuthStore';
import RoleBadge from '@/components/ui/RoleBadge';
import ProfileAvatar from './ProfileAvatar';

export default function ProfileHero({ profile, conceal = false, actions }: { profile: Partial<Profile>; conceal?: boolean; actions?: ReactNode }) {
  const privateAccount = profile.isPublic === false;
  return <section className="overflow-hidden rounded-[28px] border border-white/[0.08] bg-[#131318] shadow-[0_18px_65px_#0002]">
    <div aria-hidden="true" className="relative h-32 overflow-hidden border-b border-white/[0.035] bg-[radial-gradient(ellipse_at_15%_0%,var(--accent-muted),transparent_70%),linear-gradient(120deg,#251b23,#19191f_65%,#18191d)] sm:h-40">
      <div className="absolute -right-8 -top-28 h-80 w-80 rotate-[25deg] rounded-[64px] border border-white/[0.07]" /><div className="absolute right-24 -top-16 h-60 w-60 rotate-[25deg] rounded-[48px] border border-white/[0.045]" /><div className="absolute bottom-0 left-0 h-px w-2/3 bg-gradient-to-r from-[var(--accent-border)] to-transparent" />
    </div>
    <div className="relative px-5 pb-6 sm:px-8 sm:pb-8">
      <div className="flex items-end justify-between gap-3">
        {conceal ? <span className="relative -mt-14 inline-flex h-28 w-28 items-center justify-center rounded-[30px] border-[6px] border-[#131318] bg-zinc-800 text-zinc-400"><LockKeyhole size={32} /></span> : <ProfileAvatar url={profile.avatar} name={profile.name} className="relative -mt-14 h-28 w-28 rounded-[30px] border-[6px] border-[#131318] text-4xl font-medium sm:h-32 sm:w-32" />}
        <span className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-white/[0.065] bg-white/[0.025] px-2.5 py-1.5 text-[10px] text-zinc-400">{privateAccount ? <LockKeyhole size={12} /> : <ShieldCheck size={12} />}{t(privateAccount ? 'chat.privateAccount' : 'Public profile')}</span>
      </div>
      <div className="mt-5 flex flex-wrap items-end justify-between gap-6">
        <div className="min-w-0 max-w-full">{!conceal && <RoleBadge role={profile.role ?? null} />}<h1 className="mt-2.5 break-words text-[28px] font-semibold leading-tight tracking-[-.035em] text-zinc-50 sm:text-4xl">{conceal ? `@${profile.nickname}` : profile.name || `@${profile.nickname}`}</h1>{!conceal && <p className="mt-2.5 break-all text-sm text-zinc-500 [user-select:text]">@{profile.nickname}</p>}</div>
        {actions && <div className="flex max-w-full flex-wrap items-end gap-2.5">{actions}</div>}
      </div>
    </div>
  </section>;
}
