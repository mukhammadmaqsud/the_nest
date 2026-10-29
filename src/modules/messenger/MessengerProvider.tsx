import { useEffect, type ReactNode } from 'react';
import { MessageCircle, X } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { t } from '@/i18n';
import { useAuthStore } from '@/store/useAuthStore';
import { useMessengerController } from './useMessenger';
import { MessengerContext } from './MessengerContext';
import { personName } from './protocol';
import './messenger.css';

function AccountMessenger({ children }: { children: ReactNode }) {
  const chat = useMessengerController();
  const navigate = useNavigate();
  const standalone = useLocation().pathname.startsWith('/chat');
  const teacher = useAuthStore(state => state.user?.role === 'TEACHER');
  const { notification, dismissNotification } = chat;
  const notificationId = notification?.id;
  useEffect(() => {
    if (!notificationId) return;
    const timer = setTimeout(dismissNotification, 6000);
    return () => clearTimeout(timer);
  }, [notificationId, dismissNotification]);
  return <MessengerContext.Provider value={chat}><div className="contents" data-app-unsaved={Object.values(chat.drafts).some(value => !!value) || chat.pending.length > 0}>{children}</div>
    {notification && <aside className="chat-toast" role="status" aria-live="polite">
      <button className="chat-toast-open" onClick={() => { chat.dismissNotification(); navigate(standalone ? '/chat' : teacher ? '/teacher/messenger' : '/app/messenger'); void chat.open(notification.peer.id); }}>
        <span className="chat-toast-icon"><MessageCircle size={21} /></span><span className="min-w-0"><strong>{personName(notification.peer)}</strong><span>{notification.contactRequest ? t('chat.requestNotification') : notification.sticker ? t(`chat.sticker.${notification.sticker}`) : notification.body}</span></span>
      </button><button className="chat-icon-button" onClick={chat.dismissNotification} aria-label={t('chat.dismiss')}><X size={17} /></button>
    </aside>}
  </MessengerContext.Provider>;
}

export default function MessengerProvider({ children }: { children: ReactNode }) {
  const id = useAuthStore(state => state.user?.id);
  // Keep the same provider mounted across connectivity changes so unsent
  // drafts stay in memory. The client and API guard already block offline I/O.
  return id ? <AccountMessenger key={id}>{children}</AccountMessenger> : children;
}
