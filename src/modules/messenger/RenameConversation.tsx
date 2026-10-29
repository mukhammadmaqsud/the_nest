import { useState } from 'react';
import { t } from '@/i18n';
import { conversationName, type Conversation } from './protocol';
import SettingsPanel from '@/components/ui/SettingsPanel';

export default function RenameConversation({ conversation, onClose, onSave }: { conversation: Conversation; onClose: () => void; onSave: (alias: string) => Promise<boolean> }) {
  const [value, setValue] = useState(conversation.alias ?? '');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  return <SettingsPanel title={t('chat.renameConversation')} onClose={() => busy ? false : onClose()}>
    <form className="chat-rename-form" data-app-unsaved={busy || value !== (conversation.alias ?? '')} onSubmit={async event => { event.preventDefault(); setBusy(true); setFailed(false); if (await onSave(value.trim())) onClose(); else { setBusy(false); setFailed(true); } }}>
      <p className="settings-hint !mt-0">{t('chat.renameHint')}</p>
      <label className="mt-6 block text-sm text-zinc-400">{t('chat.contactName')}<input className="chat-rename-input" data-autofocus maxLength={100} placeholder={conversationName({ ...conversation, alias: '' })} value={value} disabled={busy} onChange={event => setValue(event.target.value)} /></label>
      {failed && <p className="settings-hint text-rose-300" role="alert">{t('chat.error')}</p>}
      <div className="settings-footer"><button type="button" disabled={busy} onClick={onClose} className="app-button app-button-secondary">{t('chat.cancel')}</button><button type="submit" disabled={busy} className="app-button app-button-primary">{t(busy ? 'Saving…' : 'chat.saveContact')}</button></div>
    </form>
  </SettingsPanel>;
}
