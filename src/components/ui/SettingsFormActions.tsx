import { Check, LoaderCircle } from 'lucide-react';
import { t } from '@/i18n';

export default function SettingsFormActions({ busy, dirty, canSave = dirty, onCancel, error, saved }: { busy: boolean; dirty: boolean; canSave?: boolean; onCancel: () => void; error?: string; saved?: boolean }) {
  return <div className="settings-form-actions">
    {dirty && <p className="settings-form-hint">{t('profileSettings.unsaved')}</p>}
    <div className="settings-form-buttons">
      {dirty && <button type="button" disabled={busy} onClick={onCancel} className="app-button app-button-secondary">{t('Cancel')}</button>}
      <button type="submit" disabled={busy || !canSave} aria-busy={busy} className="app-button app-button-primary">{busy ? <LoaderCircle size={16} className="motion-safe:animate-spin" /> : <Check size={16} />}{t(busy ? 'Saving…' : 'Save')}</button>
    </div>
    {error && <p className="settings-form-error" role="alert">{error}</p>}
    {saved && !dirty && <p className="settings-form-success" role="status">{t('profileSettings.saved')}</p>}
  </div>;
}
