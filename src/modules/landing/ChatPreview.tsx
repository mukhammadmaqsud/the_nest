import { useRef, useState, type FormEvent } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowLeft, CheckCheck, Send, ShieldCheck } from 'lucide-react';
import { t, formatDate } from '@/i18n';
import { boundedMessage } from './demo';

type Message = { id: string; text: string; mine: boolean; time: string };
export default function ChatPreview() {
  const reduced = useReducedMotion();
  const [text, setText] = useState('');
  const [messages, setMessages] = useState<Message[]>([{ id: 'example1', text: t('welcome.chat1'), mine: false, time: '14:20' }, { id: 'example2', text: t('welcome.chat2'), mine: true, time: '14:21' }]);
  const [contacts, setContacts] = useState(false);
  const list = useRef<HTMLDivElement>(null);
  const send = (event: FormEvent) => {
    event.preventDefault(); const body = boundedMessage(text); if (!body) return;
    setMessages(current => [...current.slice(-7), { id: crypto.randomUUID(), text: body, mine: true, time: formatDate(Date.now(), { hour: '2-digit', minute: '2-digit' }) }]); setText('');
    requestAnimationFrame(() => list.current?.scrollTo({ top: list.current.scrollHeight, behavior: reduced ? 'instant' : 'smooth' }));
  };
  return <div className="demo-chat">
    <aside className="demo-chat-contacts" data-mobile-open={contacts}><h3>{t('Messenger')}</h3><span>{t('demo.sampleChat')}</span><button type="button" onClick={() => setContacts(false)}><span className="demo-chat-avatar">D</span><span><strong>{t('welcome.chatName')}</strong><small>{t('welcome.chat1')}</small></span></button><p><ShieldCheck size={15} />{t('welcome.chatPrivacy')}</p></aside>
    <div className="demo-chat-conversation"><header><button type="button" className="demo-icon demo-chat-back" aria-label={t('demo.chatList')} onClick={() => setContacts(value => !value)}><ArrowLeft size={17} /></button><span className="demo-chat-avatar">D</span><div><h3>{t('welcome.chatName')}</h3><span>@diyor</span></div><span className="demo-chat-caption">{t('demo.sampleChat')}</span></header><div className="demo-chat-messages" ref={list}><div className="chat-day"><span>{t('welcome.today')}</span></div>{messages.map(message => <motion.div key={message.id} className={`chat-message-row ${message.mine ? 'is-mine' : ''}`} initial={reduced ? false : { opacity: 0, y: 12, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ duration: reduced ? 0 : 0.32 }}><div className="chat-bubble"><p className="chat-message-body">{message.text}</p><div className="chat-message-meta"><time>{message.time}</time>{message.mine && <CheckCheck size={13} />}</div></div></motion.div>)}</div><form className="chat-composer" onSubmit={send}><label className="sr-only" htmlFor="demo-chat-input">{t('demo.messageText')}</label><textarea id="demo-chat-input" rows={1} maxLength={300} value={text} onChange={event => setText(event.target.value)} placeholder={t('welcome.chatPlaceholder')} onKeyDown={event => { if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); event.currentTarget.form?.requestSubmit(); } }} /><button type="submit" className="demo-chat-send" aria-label={t('demo.sendMessage')} disabled={!text.trim()}><Send size={18} /></button></form><p className="demo-chat-disclaimer">{t('demo.chatHint')}</p></div>
  </div>;
}
