import { useLayoutEffect, useRef, useState } from 'react';
import { LoaderCircle, Trash2 } from 'lucide-react';
import { t } from '@/i18n';
import { useBackLayer } from '@/lib/useBackLayer';

export default function DeleteConfirmation({ peerName, conversation = false, clearHistory = false, onClose, onConfirm }: {
  peerName: string; conversation?: boolean; clearHistory?: boolean; onClose: () => void; onConfirm: (everyone: boolean) => Promise<boolean>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [everyone, setEveryone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  useBackLayer(true, () => busy ? false : onClose());
  useLayoutEffect(() => { dialog.current?.showModal(); }, []);
  return <dialog ref={dialog} className="chat-delete-dialog" aria-labelledby="delete-chat-title" onCancel={event => { event.preventDefault(); if (!busy) onClose(); }} onClick={event => { if (!busy && event.target === event.currentTarget) onClose(); }}>
    <div className="chat-delete-surface">
      <span className="chat-delete-icon"><Trash2 size={21} /></span>
      <h2 id="delete-chat-title">{t(clearHistory ? 'chat.clearHistoryTitle' : conversation ? 'chat.deleteConversationTitle' : 'chat.deleteTitle')}</h2>
      <p>{t(clearHistory ? 'chat.clearHistoryHint' : conversation ? 'chat.deleteConversationHint' : 'chat.deleteMessageHint')}</p>
      <label><input type="checkbox" checked={everyone} disabled={busy} onChange={event => setEveryone(event.target.checked)} /><span>{t('chat.alsoDeleteFor', { name: peerName })}</span></label>
      {failed && <p className="text-rose-300" role="alert">{t('chat.error')}</p>}
      <footer><button disabled={busy} onClick={onClose} autoFocus>{t('chat.cancel')}</button><button className="is-destructive" disabled={busy} onClick={async () => { setBusy(true); setFailed(false); const success = await onConfirm(everyone); if (success) onClose(); else { setBusy(false); setFailed(true); } }}>{busy && <LoaderCircle size={15} className="animate-spin" />}{t('chat.delete')}</button></footer>
    </div>
  </dialog>;
}
