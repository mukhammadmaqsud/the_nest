import type { ChangeEventHandler, Dispatch, FormEventHandler, SetStateAction } from 'react';
import { Check, LoaderCircle } from 'lucide-react';
import { t, type TranslationKey } from '@/i18n';
import type { Profile } from '@/store/useAuthStore';
import ProfilePhotoField from './ProfilePhotoField';

export type EditableSection = 'profile' | 'links' | 'privacy';

interface Props {
  section: EditableSection;
  draft: Profile;
  setDraft: Dispatch<SetStateAction<Profile>>;
  preview: string;
  busy: boolean;
  dirty: boolean;
  onPhoto: ChangeEventHandler<HTMLInputElement>;
  onSave: FormEventHandler;
  onCancel: () => void;
}

export default function ProfileSettingsForm({ section, draft, setDraft, preview, busy, dirty, onPhoto, onSave, onCancel }: Props) {
  const input = 'app-field mt-2';
  const teacher = draft.role === 'TEACHER';
  return <form onSubmit={onSave} className="app-settings-section profile-settings-form">
    <h2 className="app-settings-title">{t(`profileSettings.${section}`)}</h2>
    <p className="app-settings-description">{t(`profileSettings.${section}Hint`)}</p>
    <fieldset disabled={busy} className="profile-settings-fields">
      {section === 'profile' && <>
        <ProfilePhotoField name={draft.name} url={preview || draft.avatar} disabled={busy} onChange={onPhoto} />
        <div className="profile-settings-field-pair">
          {(['nickname', 'name'] as const).map(key => <label key={key}>{t(key)}<input autoComplete={key === 'name' ? 'name' : 'username'} required maxLength={key === 'nickname' ? 40 : 100} value={draft[key]} onChange={e => setDraft(value => ({ ...value, [key]: e.target.value }))} className={input} /></label>)}
        </div>
        <label>{t('Bio')}<textarea maxLength={1000} rows={3} value={draft.bio} onChange={e => setDraft(value => ({ ...value, bio: e.target.value }))} className={input} /></label>
        <div className="profile-settings-learning"><h3 className="profile-settings-group-title">{t(teacher ? 'profileSettings.teaching' : 'profileSettings.learning')}</h3>
          <label>{teacher ? t('Teaching goal') : t('Current goal')}<input maxLength={240} value={draft.currentGoal} onChange={e => setDraft(value => ({ ...value, currentGoal: e.target.value }))} className={input} /></label>
          <label>{teacher ? t('Teaching subjects') : t('Interests')}<input value={draft.interests.join(',')} onChange={e => setDraft(value => ({ ...value, interests: e.target.value.split(',') }))} className={input} aria-describedby="profile-interests-hint" /><small id="profile-interests-hint">{t('interestsHint')}</small></label>
        </div>
      </>}
      {section === 'links' && <div className="profile-settings-field-pair">
        {['website', 'telegram', 'instagram', 'github', 'linkedin'].map(key => <label key={key}>{t(`social.${key}` as TranslationKey)}<input type="url" placeholder="https://…" value={draft.socials[key] ?? ''} onChange={e => setDraft(value => {
          const socials = { ...value.socials };
          if (e.target.value) socials[key] = e.target.value; else delete socials[key];
          return { ...value, socials };
        })} className={input} /></label>)}
      </div>}
      {section === 'privacy' && <label className="app-settings-toggle"><span><span className="block text-sm text-zinc-200">{t(draft.isPublic ? 'profileSettings.visible' : 'profileSettings.hidden')}</span><small>{t(draft.isPublic ? 'profileSettings.visibleHint' : 'profileSettings.hiddenHint')}</small></span><input type="checkbox" role="switch" checked={draft.isPublic} onChange={e => setDraft(value => ({ ...value, isPublic: e.target.checked }))} className="app-switch" /></label>}
    </fieldset>
    <div className="profile-settings-save">
      <button type="submit" disabled={busy || !dirty && (section !== 'profile' || draft.onboardingComplete)} aria-busy={busy} className="app-button app-button-primary">{busy ? <LoaderCircle size={16} className="motion-safe:animate-spin" /> : <Check size={16} />}{t(busy ? 'Saving…' : 'Save')}</button>
      {dirty && <button type="button" disabled={busy} onClick={onCancel} className="app-button app-button-secondary">{t('Cancel')}</button>}
      {dirty && <span className="profile-settings-save-hint">{t('profileSettings.unsaved')}</span>}
    </div>
  </form>;
}
