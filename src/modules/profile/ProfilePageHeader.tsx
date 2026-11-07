import { Settings2 } from 'lucide-react';
import { t } from '@/i18n';

export default function ProfilePageHeader({ settings, busy = false, onProfile, onSettings }: { settings: boolean; busy?: boolean; onProfile: () => void; onSettings: () => void }) {
  return <header className="profile-settings-header">
    <h1 className="app-page-title">{t(settings ? 'Settings' : 'Profile')}</h1>
    <div className="profile-view-switch" role="group" aria-label={t('Profile navigation')}>
      <button type="button" disabled={busy} onClick={onProfile} aria-pressed={!settings}>{t('Profile')}</button>
      <button type="button" disabled={busy} onClick={onSettings} aria-pressed={settings}><Settings2 size={14} aria-hidden="true" />{t('Settings')}</button>
    </div>
  </header>;
}
