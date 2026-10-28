import { useState } from 'react';
import { KeyRound } from 'lucide-react';
import { t } from '@/i18n';
import Modal from '@/components/ui/Modal';
import { useRubyStore } from '@/store/useRubyStore';

export default function PersonalKey({ available }: { available: boolean }) {
  const { personalKey, setPersonalKey, sending } = useRubyStore();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState(false);
  const close = () => { setOpen(false); setDraft(''); setError(false); };
  return <>
    <button type="button" className="ruby-key-control" disabled={sending || !available} onClick={() => setOpen(true)}><KeyRound size={14} />{personalKey ? t('ruby.personalMode') : t('ruby.connectKey')}</button>
    {open && <Modal compact title={t('ruby.personalTitle')} onClose={close}>
      <p className="text-sm leading-6 text-zinc-300">{t('ruby.personalExplanation')}</p>
      <p className="mt-3 text-sm leading-6 text-zinc-400" id="ruby-key-help">{t('ruby.personalStorage')}</p>
      {personalKey ? <div className="mt-5"><p className="mb-4 text-sm text-zinc-300">{t('ruby.personalSelected')}</p><button type="button" className="app-button app-button-secondary" onClick={() => { setPersonalKey(''); close(); }}>{t('ruby.disconnectKey')}</button></div> : <form className="mt-5" onSubmit={event => {
        event.preventDefault();
        if (!/^AIza[A-Za-z0-9_-]{35}$/.test(draft.trim())) { setError(true); return; }
        setPersonalKey(draft.trim()); close();
      }}>
        <label className="block text-sm" htmlFor="ruby-personal-key">{t('ruby.personalKeyLabel')}</label>
        <input id="ruby-personal-key" type="password" name="gemini-api-key" autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={200} value={draft} onChange={event => { setDraft(event.target.value); setError(false); }} aria-describedby="ruby-key-help" className="ruby-key-input mt-2 w-full" />
        {error && <p className="mt-3 text-sm text-rose-300" role="alert">{t('ruby.personalKeyInvalid')}</p>}
        <a className="mt-4 inline-block text-sm text-accent-soft underline underline-offset-4" href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">{t('ruby.getKey')}</a>
        <div className="mt-5 flex flex-wrap justify-end gap-2"><button type="button" className="app-button app-button-secondary" onClick={close}>{t('Cancel')}</button><button type="submit" disabled={!draft.trim()} className="app-button app-button-primary">{t('ruby.useKey')}</button></div>
      </form>}
    </Modal>}
  </>;
}
