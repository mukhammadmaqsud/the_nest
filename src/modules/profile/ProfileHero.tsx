import type { ReactNode } from 'react';
import { LockKeyhole, ShieldCheck } from 'lucide-react';
import { t } from '@/i18n';
import type { Profile } from '@/store/useAuthStore';
import RoleBadge from '@/components/ui/RoleBadge';
import ProfileAvatar from './ProfileAvatar';

export default function ProfileHero({ profile, conceal = false, actions, actionsClassName }: { profile: Partial<Profile>; conceal?: boolean; actions?: ReactNode; actionsClassName?: string }) {
  const privateAccount = profile.isPublic === false;
  return <section className="profile-hero">
    <div className="profile-identity">
      {conceal ? <span className="profile-identity-avatar"><LockKeyhole size={28} /></span> : <ProfileAvatar url={profile.avatar} name={profile.name} className="profile-identity-avatar" />}
      <div className="min-w-0 flex-1">
        <h1>{conceal ? `@${profile.nickname}` : profile.name || `@${profile.nickname}`}</h1>
        {!conceal && <p className="profile-identity-nickname">@{profile.nickname}</p>}
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2">
          {!conceal && <RoleBadge role={profile.role ?? null} />}
          <span className="inline-flex items-center gap-1.5 text-xs text-zinc-400">{privateAccount ? <LockKeyhole size={12} /> : <ShieldCheck size={12} />}{t(privateAccount ? 'chat.privateAccount' : 'Public profile')}</span>
        </div>
      </div>
    </div>
    {actions && <div className={`profile-hero-actions mt-6 ${actionsClassName ?? 'flex flex-wrap items-stretch gap-2.5'}`}>{actions}</div>}
  </section>;
}
