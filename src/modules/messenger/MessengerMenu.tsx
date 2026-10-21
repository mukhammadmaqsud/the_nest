import { Ban, Download, ExternalLink, MessageCircle, Settings2, UserPlus, UserRound, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { t } from '@/i18n';
import MessengerDrawer from './MessengerDrawer';
import ProfileAvatar from '@/modules/profile/ProfileAvatar';
import AccountActions from '@/modules/profile/AccountActions';
import { useAuthStore } from '@/store/useAuthStore';
import { AppRefreshButton } from '@/components/AppUpdates';

export type MessengerSection = 'chats' | 'contacts' | 'blocked';

export default function MessengerMenu({ section, standalone, onClose, onSection, onProfile, onAddContact, onInvite, onInstall }: {
  section: MessengerSection; standalone: boolean; onClose: () => void;
  onSection: (section: MessengerSection) => void; onProfile: () => void;
  onAddContact: () => void; onInvite: () => void; onInstall?: () => void;
}) {
  const user = useAuthStore(state => state.user)!;
  const profilePath = standalone ? '/chat/profile' : user.role === 'TEACHER' ? '/teacher/profile' : '/profile';
  const sections = [
    { id: 'chats', label: t('chat.conversations'), icon: MessageCircle },
    { id: 'contacts', label: t('contacts.title'), icon: Users },
  ] as const;
  return <MessengerDrawer onClose={onClose}>
    <button type="button" className="chat-navigation-account" onClick={onProfile}>
      <ProfileAvatar url={user.profile.avatar} name={user.profile.name} className="h-16 w-16 rounded-[22px] text-2xl" />
      <strong>{user.profile.name}</strong><span>@{user.profile.nickname}</span>
    </button>
    <nav aria-label={t('contacts.navigation')} className="chat-navigation-links">
      {sections.map(({ id, label, icon: Icon }) => <button key={id} type="button" aria-current={section === id ? 'page' : undefined} onClick={() => onSection(id)}><Icon size={20} /><span>{label}</span></button>)}
      <button type="button" onClick={onAddContact}><UserPlus size={20} /><span>{t('contacts.add')}</span></button>
      <div className="chat-navigation-divider" />
      <button type="button" onClick={onProfile}><UserRound size={20} /><span>{t('chat.myProfile')}</span></button>
      <Link to={`${profilePath}?view=settings`} onClick={onClose}><Settings2 size={20} /><span>{t('Settings')}</span></Link>
      <AppRefreshButton />
      <button type="button" aria-current={section === 'blocked' ? 'page' : undefined} onClick={() => onSection('blocked')}><Ban size={20} /><span>{t('contacts.blocked')}</span></button>
      <div className="chat-navigation-divider" />
      <button type="button" onClick={onInvite}><UserPlus size={20} /><span>{t('chat.invitePeople')}</span></button>
      <Link to={standalone ? user.role === 'TEACHER' ? '/teacher' : '/app' : '/chat'} onClick={onClose}><ExternalLink size={20} /><span>{t(standalone ? 'chat.openAnorDesk' : 'chat.standalone')}</span></Link>
      {onInstall && <button type="button" onClick={onInstall}><Download size={20} /><span>{t('chat.install')}</span></button>}
    </nav>
    <footer className="chat-navigation-footer"><AccountActions /><p>AnorDesk Messenger<span>{t('chat.learningSpace')}</span></p></footer>
  </MessengerDrawer>;
}
