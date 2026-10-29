import type { ReactNode } from 'react';
import { t } from '@/i18n';
import SettingsPanel from '@/components/ui/SettingsPanel';

export default function MessengerDrawer({ children, onClose, open = true, title = t('chat.navigation'), onBack, page = 'menu' }: { children: ReactNode; onClose: () => void; open?: boolean; title?: string; onBack?: (page?: 'menu' | 'settings') => void; page?: string }) {
  if (!open) return null;
  return <SettingsPanel title={title} onClose={onClose} onBack={onBack ? () => onBack() : undefined}
    className={`chat-settings-panel ${page !== 'menu' ? 'is-settings' : ''}`} bodyClassName="chat-settings-panel-body">
    <div key={page} className="chat-navigation-content">{children}</div>
  </SettingsPanel>;
}
