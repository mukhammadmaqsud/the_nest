import { useRef, useState } from 'react';
import { ChevronDown, KeyRound } from 'lucide-react';
import { t } from '@/i18n';
import { useRubyStore } from '@/store/useRubyStore';

export default function PersonalKey({ available }: { available: boolean }) {
  const { personalKey, setPersonalKey, sending } = useRubyStore();
  const [draft, setDraft] = useState('');
  const [error, setError] = useState(false);
  const disclosure = useRef<HTMLDetailsElement>(null);
  const finish = () => { setDraft(''); setError(false); if (disclosure.current) disclosure.current.open = false; };
  return <details className="ruby-personal-key" ref={disclosure}>
    <summary className="ruby-key-control"><KeyRound size={15} /><span>{personalKey ? t('ruby.personalMode') : t('ruby.connectKey')}</span><ChevronDown size={14} /></summary>
    <p>{t('ruby.personalExplanation')}</p><p id="ruby-key-help">{t('ruby.personalStorage')}</p>
    {personalKey ? <><p>{t('ruby.personalSelected')}</p><button type="button" disabled={sending} className="app-button app-button-secondary" onClick={() => { setPersonalKey(''); finish(); }}>{t('ruby.disconnectKey')}</button></> : <form onSubmit={event => {
      event.preventDefault();
      if (!/^AIza[A-Za-z0-9_-]{35}$/.test(draft.trim())) { setError(true); return; }
      setPersonalKey(draft.trim()); finish();
    }}>
      <label htmlFor="ruby-personal-key">{t('ruby.personalKeyLabel')}</label>
      <input id="ruby-personal-key" type="password" name="gemini-api-key" autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={200} value={draft} disabled={sending || !available} onChange={event => { setDraft(event.target.value); setError(false); }} aria-describedby="ruby-key-help" className="ruby-key-input" />
      {error && <p role="alert">{t('ruby.personalKeyInvalid')}</p>}
      <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">{t('ruby.getKey')}</a>
      <button type="submit" disabled={!available || sending || !draft.trim()} className="app-button app-button-primary">{t('ruby.useKey')}</button>
    </form>}
  </details>;
}
