import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { UserRound, X } from 'lucide-react';
import { t } from '@/i18n';
import { useAuthStore } from '@/store/useAuthStore';

export default function ProfileCompletionNotice({ profilePath }: { profilePath: string }) {
  const user = useAuthStore(state => state.user);
  const { pathname } = useLocation();
  const key = `anordesk-profile-reminder-${user?.id}`;
  const [dismissed, setDismissed] = useState<string | null>(() => {
    try { return sessionStorage.getItem(key) === 'dismissed' ? key : null; } catch { return null; }
  });
  if (!user || user.profile.onboardingComplete || pathname === profilePath || dismissed === key) return null;
  return <aside role="status" className="flex shrink-0 items-center gap-2 border-b border-white/[0.07] bg-accent-muted pl-4 pr-1 text-xs text-zinc-300">
    <UserRound size={16} className="shrink-0 text-accent-soft" aria-hidden="true" />
    <span className="min-w-0 flex-1 py-2">{t('profile.reminder')}</span>
    <Link to={`${profilePath}?view=settings`} className="inline-flex min-h-11 shrink-0 items-center rounded-lg px-2 font-medium text-accent-soft">{t('Settings')}</Link>
    <button type="button" aria-label={t('profile.reminderLater')} className="app-icon-button" onClick={() => {
      setDismissed(key); try { sessionStorage.setItem(key, 'dismissed'); } catch { /* Optional reminder remains dismissible without storage. */ }
    }}><X size={17} /></button>
  </aside>;
}
