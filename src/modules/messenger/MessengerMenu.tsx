import { Ban, Download, ExternalLink, MessageCircle, Settings2, UserPlus, UserRound, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { t } from '@/i18n';
import MessengerDrawer from './MessengerDrawer';
import ProfileAvatar from '@/modules/profile/ProfileAvatar';
import AccountActions from '@/modules/profile/AccountActions';
import { useAuthStore } from '@/store/useAuthStore';
import MessengerSettings from './MessengerSettings';
import { settingsTitles, type MessengerMenuPage } from './settingsNavigation';
import type { MessengerAppearance } from './appearance';

export type MessengerSection = 'chats' | 'contacts' | 'blocked';

export default function MessengerMenu({ section, standalone, onClose, onSection, onProfile, onAddContact, onInvite, onInstall, open, page, onPage, appearance, onAppearance }: {
  section: MessengerSection; standalone: boolean; onClose: () => void;
  onSection: (section: MessengerSection) => void; onProfile: () => void;
  onAddContact: () => void; onInvite: () => void; onInstall?: () => void;
  open: boolean; page: MessengerMenuPage; onPage: (page: MessengerMenuPage) => void;
  appearance: MessengerAppearance; onAppearance: (value: MessengerAppearance) => void;
}) {
  const user = useAuthStore(state => state.user)!;
  const sections = [
    { id: 'chats', label: t('chat.conversations'), icon: MessageCircle },
    { id: 'contacts', label: t('contacts.title'), icon: Users },
  ] as const;
  return <MessengerDrawer open={open} onClose={onClose} page={page} title={page === 'menu' ? t('chat.navigation') : t(settingsTitles[page])} onBack={page === 'menu' ? undefined : destination => onPage(destination ?? (page === 'settings' ? 'menu' : 'settings'))}>
    {page !== 'menu' ? <MessengerSettings page={page} onPage={onPage} onBlocked={() => onSection('blocked')} appearance={appearance} onAppearance={onAppearance} /> : <>
    <button type="button" className="chat-navigation-account" onClick={onProfile}>
      <ProfileAvatar url={user.profile.avatar} name={user.profile.name} className="h-11 w-11 rounded-2xl text-xl" />
      <span><strong>{user.profile.name}</strong><small>@{user.profile.nickname}</small></span>
    </button>
    <nav aria-label={t('contacts.navigation')} className="chat-navigation-links">
      {sections.map(({ id, label, icon: Icon }) => <button key={id} type="button" aria-current={section === id ? 'page' : undefined} onClick={() => onSection(id)}><Icon size={20} /><span>{label}</span></button>)}
      <button type="button" onClick={onAddContact}><UserPlus size={20} /><span>{t('contacts.add')}</span></button>
      <div className="chat-navigation-divider" />
      <button type="button" onClick={onProfile}><UserRound size={20} /><span>{t('chat.myProfile')}</span></button>
      <button type="button" onClick={() => onPage('settings')}><Settings2 size={20} /><span>{t('Settings')}</span></button>
      <button type="button" aria-current={section === 'blocked' ? 'page' : undefined} onClick={() => onSection('blocked')}><Ban size={20} /><span>{t('contacts.blocked')}</span></button>
      <div className="chat-navigation-divider" />
      <button type="button" onClick={onInvite}><UserPlus size={20} /><span>{t('chat.invitePeople')}</span></button>
      <Link to={standalone ? user.role === 'TEACHER' ? '/teacher' : '/app' : '/chat'} onClick={onClose}><ExternalLink size={20} /><span>{t(standalone ? 'chat.openAnorDesk' : 'chat.standalone')}</span></Link>
      {onInstall && <button type="button" onClick={onInstall}><Download size={20} /><span>{t('chat.install')}</span></button>}
    </nav>
    <footer className="chat-navigation-footer"><AccountActions /><p>AnorDesk Messenger</p></footer>
    </>}
  </MessengerDrawer>;
}
