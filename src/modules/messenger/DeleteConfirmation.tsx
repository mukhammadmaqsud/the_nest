import { useState } from 'react';
import { LoaderCircle } from 'lucide-react';
import { t } from '@/i18n';
import Modal from '@/components/ui/Modal';

export default function DeleteConfirmation({ peerName, conversation = false, clearHistory = false, onClose, onConfirm }: {
  peerName: string; conversation?: boolean; clearHistory?: boolean; onClose: () => void; onConfirm: (everyone: boolean) => Promise<boolean>;
}) {
  const [everyone, setEveryone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  return <Modal compact title={t(clearHistory ? 'chat.clearHistoryTitle' : conversation ? 'chat.deleteConversationTitle' : 'chat.deleteTitle')} onClose={() => busy ? false : onClose()}>
    <p className="text-sm leading-6 text-zinc-400">{t(clearHistory ? 'chat.clearHistoryHint' : conversation ? 'chat.deleteConversationHint' : 'chat.deleteMessageHint')}</p>
    <label className="mt-4 flex min-h-11 items-center gap-3 text-sm text-zinc-300"><input type="checkbox" checked={everyone} disabled={busy} onChange={event => setEveryone(event.target.checked)} className="h-4 w-4 shrink-0 accent-[var(--accent-hex)]" /><span>{t('chat.alsoDeleteFor', { name: peerName })}</span></label>
    {failed && <p className="mt-3 text-sm text-rose-300" role="alert">{t('chat.error')}</p>}
    <div className="settings-footer"><button type="button" disabled={busy} onClick={onClose} data-autofocus className="app-button app-button-secondary">{t('chat.cancel')}</button><button type="button" className="app-button bg-rose-500/15 text-rose-300" disabled={busy} onClick={async () => { setBusy(true); setFailed(false); const success = await onConfirm(everyone); if (success) onClose(); else { setBusy(false); setFailed(true); } }}>{busy && <LoaderCircle size={15} className="animate-spin" />}{t('chat.delete')}</button></div>
  </Modal>;
}
