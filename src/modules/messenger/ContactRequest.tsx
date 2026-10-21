import { useState } from 'react';
import { Check, Clock3, LoaderCircle, LockKeyhole, Send, X } from 'lucide-react';
import { t } from '@/i18n';
import type { Conversation } from './protocol';

export default function ContactRequest({ conversation, connected, onAction }: { conversation: Conversation; connected: boolean; onAction: (action: 'contactRequest' | 'contactRespond', data?: Record<string, unknown>) => Promise<boolean> }) {
  const [busy, setBusy] = useState(false);
  const status = conversation.requestStatus;
  const act = async (action: 'contactRequest' | 'contactRespond', data?: Record<string, unknown>) => { setBusy(true); await onAction(action, data); setBusy(false); };
  return <div className="chat-contact-request" role="status">
    <span className="chat-contact-request-icon">{status === 'outgoing' ? <Clock3 size={21} /> : <LockKeyhole size={21} />}</span>
    <div><h3>{t(status === 'incoming' ? 'chat.requestIncoming' : status === 'outgoing' ? 'chat.requestSent' : status === 'declined' ? 'chat.requestDeclined' : conversation.peer.isPublic === false ? 'chat.privateAccount' : 'chat.requestConversation')}</h3><p>{t(status === 'incoming' ? 'chat.requestIncomingHint' : status === 'outgoing' ? 'chat.requestSentHint' : status === 'declined' ? 'chat.requestDeclinedHint' : 'chat.requestApprovalHint')}</p></div>
    {busy ? <LoaderCircle size={18} className="animate-spin" /> : status === 'incoming' ? <div className="chat-request-buttons"><button disabled={!connected} onClick={() => void act('contactRespond', { accept: false })}><X size={15} />{t('chat.declineRequest')}</button><button disabled={!connected} className="is-primary" onClick={() => void act('contactRespond', { accept: true })}><Check size={15} />{t('chat.acceptRequest')}</button></div> : status !== 'outgoing' && <button disabled={!connected} className="chat-request-send" onClick={() => void act('contactRequest')}><Send size={15} />{t('chat.sendRequest')}</button>}
  </div>;
}
