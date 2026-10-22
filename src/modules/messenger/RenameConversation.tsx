import { useLayoutEffect, useRef, useState } from 'react';
import { t } from '@/i18n';
import { conversationName, type Conversation } from './protocol';
import { useBackLayer } from '@/lib/useBackLayer';

export default function RenameConversation({ conversation, onClose, onSave }: { conversation: Conversation; onClose: () => void; onSave: (alias: string) => Promise<boolean> }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [value, setValue] = useState(conversation.alias ?? '');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  useBackLayer(true, () => busy ? false : onClose());
  useLayoutEffect(() => { dialog.current?.showModal(); }, []);
  return <dialog ref={dialog} className="chat-delete-dialog" aria-labelledby="rename-chat-title" onCancel={event => { event.preventDefault(); if (!busy) onClose(); }}>
    <form className="chat-delete-surface chat-rename-form" onSubmit={async event => { event.preventDefault(); setBusy(true); setFailed(false); if (await onSave(value.trim())) onClose(); else { setBusy(false); setFailed(true); } }}>
      <h2 id="rename-chat-title">{t('chat.renameConversation')}</h2><p>{t('chat.renameHint')}</p>
      <label className="!block">{t('chat.contactName')}<input className="chat-rename-input" autoFocus maxLength={100} placeholder={conversationName({ ...conversation, alias: '' })} value={value} disabled={busy} onChange={event => setValue(event.target.value)} /></label>
      {failed && <p role="alert">{t('chat.error')}</p>}
      <footer><button type="button" disabled={busy} onClick={onClose}>{t('chat.cancel')}</button><button type="submit" disabled={busy} className="!text-accent-soft">{t(busy ? 'Saving…' : 'chat.saveContact')}</button></footer>
    </form>
  </dialog>;
}
