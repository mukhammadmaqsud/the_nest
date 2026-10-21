import { useEffect, useLayoutEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { Eraser, LockKeyhole, Pencil, Pin, Trash2, UserPlus, UserRound } from 'lucide-react';
import { t } from '@/i18n';
import RoleBadge from '@/components/ui/RoleBadge';
import { conversationName, type Conversation } from './protocol';

export default function ConversationActions({ conversation, anchor, teacher, connected, onClose, onRename, onPin, onClear, onDelete, standalone = false, onContact }: {
  conversation: Conversation; anchor: DOMRect; teacher: boolean; connected: boolean;
  onClose: () => void; onRename: () => void; onPin: () => void; onClear: () => void; onDelete: () => void;
  standalone?: boolean; onContact: () => void;
}) {
  const menu = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const element = menu.current;
    if (!element) return;
    element.showPopover();
    const viewport = window.visualViewport;
    const left = viewport?.offsetLeft ?? 0, top = viewport?.offsetTop ?? 0;
    const right = left + (viewport?.width ?? innerWidth), bottom = top + (viewport?.height ?? innerHeight);
    element.style.left = `${Math.max(left + 8, Math.min(anchor.right - element.offsetWidth, right - element.offsetWidth - 8))}px`;
    element.style.top = `${Math.max(top + 8, Math.min(anchor.bottom + 6 + element.offsetHeight < bottom - 8 ? anchor.bottom + 6 : anchor.top - element.offsetHeight - 6, bottom - element.offsetHeight - 8))}px`;
    element.querySelector<HTMLElement>('[role=menuitem]')?.focus({ preventScroll: true });
  }, [anchor]);
  useEffect(() => {
    window.addEventListener('resize', onClose);
    window.addEventListener('scroll', onClose, true);
    return () => { window.removeEventListener('resize', onClose); window.removeEventListener('scroll', onClose, true); };
  }, [onClose]);
  return <div ref={menu} popover="auto" role="menu" aria-label={t('chat.conversationActions')} className="chat-actions-popover chat-conversation-menu" onToggle={event => { if (event.newState === 'closed') onClose(); }} onKeyDown={event => {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const items = [...event.currentTarget.querySelectorAll<HTMLElement>('[role=menuitem]:not(:disabled)')];
    const index = items.indexOf(document.activeElement as HTMLElement);
    items[event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1 : (index + (event.key === 'ArrowUp' ? -1 : 1) + items.length) % items.length]?.focus();
  }}>
    <header><strong>{conversationName(conversation)}</strong><span>@{conversation.peer.username}</span>{conversation.peer.isPublic === false ? <span className="chat-private-label"><LockKeyhole size={11} />{t('chat.privateAccount')}</span> : <RoleBadge role={conversation.peer.role} />}</header>
    <Link role="menuitem" className="chat-action-button" to={`${standalone ? '/chat' : teacher ? '/teacher' : ''}/u/${conversation.peer.username}`} onClick={onClose}><UserRound size={17} />{t('chat.viewProfile')}</Link>
    <button role="menuitem" className="chat-action-button" onClick={onContact}><UserPlus size={17} />{t('contacts.manage')}</button>
    <button role="menuitem" className="chat-action-button" disabled={!connected} onClick={onRename}><Pencil size={17} />{t('chat.renameConversation')}</button>
    <button role="menuitem" className="chat-action-button" disabled={!connected} onClick={onPin}><Pin size={17} />{t(conversation.pinned ? 'chat.unpinConversation' : 'chat.pinConversation')}</button>
    <div className="my-1 border-t border-white/[0.06]" />
    <button role="menuitem" className="chat-action-button" disabled={!connected || conversation.canSend === false} onClick={onClear}><Eraser size={17} />{t('chat.clearHistory')}</button>
    <button role="menuitem" className="chat-action-button text-rose-300" disabled={!connected} onClick={onDelete}><Trash2 size={17} />{t('chat.deleteConversation')}</button>
  </div>;
}
