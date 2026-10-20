import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Copy, Pencil, Pin, Trash2, X } from 'lucide-react';
import { t } from '@/i18n';
import type { ChatMessage } from './protocol';

export default function MessageActions({ message, anchor, mine, connected, pinned, onClose, onEdit, onAct }: {
  message: ChatMessage; anchor: DOMRect; mine: boolean; connected: boolean; pinned: boolean;
  onClose: () => void; onEdit: () => void; onAct: (action: 'pin' | 'delete', unpin?: boolean) => Promise<void>;
}) {
  const menu = useRef<HTMLDivElement>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [copyState, setCopyState] = useState<'idle' | 'done' | 'error'>('idle');
  useLayoutEffect(() => {
    const element = menu.current;
    if (!element) return;
    if (!element.matches(':popover-open')) element.showPopover();
    const width = element.offsetWidth, height = element.offsetHeight;
    const viewport = window.visualViewport;
    const right = (viewport?.offsetLeft ?? 0) + (viewport?.width ?? innerWidth);
    const bottom = (viewport?.offsetTop ?? 0) + (viewport?.height ?? innerHeight);
    element.style.left = `${Math.max(8, Math.min(mine ? anchor.right - width : anchor.left, right - width - 8))}px`;
    element.style.top = `${Math.max(8, Math.min(anchor.bottom + 6 + height <= bottom - 8 ? anchor.bottom + 6 : anchor.top - height - 6, bottom - height - 8))}px`;
    element.querySelector<HTMLButtonElement>('[role=menuitem]:not(:disabled)')?.focus({ preventScroll: true });
  }, [message.id, anchor, mine, confirmDelete]);
  useEffect(() => {
    const close = () => onClose();
    window.addEventListener('resize', close);
    window.addEventListener('scroll', close, true);
    return () => { window.removeEventListener('resize', close); window.removeEventListener('scroll', close, true); };
  }, [onClose]);
  return <div ref={menu} popover="auto" role="menu" aria-label={t('chat.actions')} className="chat-actions-popover" onToggle={event => { if (event.newState === 'closed') onClose(); }} onKeyDown={event => {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const buttons = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('[role=menuitem]:not(:disabled)')];
    const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
    buttons[event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 : (at + (event.key === 'ArrowUp' ? -1 : 1) + buttons.length) % buttons.length]?.focus();
  }}>
    {confirmDelete ? <>
      <p className="px-3 pb-2 pt-1 text-sm font-medium">{t('chat.deleteTitle')}</p><p className="px-3 pb-3 text-xs leading-5 text-zinc-400">{t('chat.deleteExplanation')}</p>
      <button role="menuitem" className="chat-action-button text-rose-300" disabled={!connected} onClick={() => void onAct('delete')}><Trash2 size={17} />{t('chat.deleteEveryone')}</button>
      <button role="menuitem" className="chat-action-button" onClick={() => setConfirmDelete(false)}><X size={17} />{t('chat.cancel')}</button>
    </> : <>
      {mine && !message.sticker && <button role="menuitem" className="chat-action-button" disabled={!connected} onClick={onEdit}><Pencil size={17} />{t('chat.edit')}</button>}
      <button role="menuitem" className="chat-action-button" disabled={!connected} onClick={() => void onAct('pin', pinned)}><Pin size={17} />{t(pinned ? 'chat.unpin' : 'chat.pin')}</button>
      {!message.sticker && <button role="menuitem" className="chat-action-button" onClick={() => { void navigator.clipboard.writeText(message.body).then(() => setCopyState('done')).catch(() => setCopyState('error')); }}><Copy size={17} />{t(copyState === 'done' ? 'chat.copied' : copyState === 'error' ? 'chat.copyError' : 'chat.copy')}</button>}
      <button role="menuitem" className="chat-action-button text-rose-300" disabled={!connected} onClick={() => setConfirmDelete(true)}><Trash2 size={17} />{t('chat.deleteEveryone')}</button>
    </>}
  </div>;
}
