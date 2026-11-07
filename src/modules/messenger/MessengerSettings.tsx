import ConnectedDevices from '@/modules/profile/ConnectedDevices';
import { useEffect, useState, type FormEvent } from 'react';
import { Ban, ChevronRight, Download, LockKeyhole, MessageCircle, Monitor } from 'lucide-react';
import { t } from '@/i18n';
import { useAuthStore, type Profile } from '@/store/useAuthStore';
import ProfileAvatar from '@/modules/profile/ProfileAvatar';
import ProfilePhotoField from '@/modules/profile/ProfilePhotoField';
import { AppUpdateSettings } from '@/components/AppUpdates';
import type { MessengerAppearance } from './appearance';
import { settingsTitles, type MessengerSettingsPage } from './settingsNavigation';
import SettingsSelect from '@/components/ui/SettingsSelect';
import SettingsFormActions from '@/components/ui/SettingsFormActions';
import { useLocation } from 'react-router-dom';
import { ContactEditor, ContactsPanel } from './Contacts';
import type { ChatPerson } from './protocol';

function useSaveSettings() {
  const update = useAuthStore(state => state.updateProfile);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const save = async (data: FormData | Partial<Profile>) => {
    setBusy(true); setError(''); setSaved(false);
    try { await update(data); setSaved(true); return true; }
    catch (failure) { setError(failure instanceof Error ? failure.message : t('error.generic')); return false; }
    finally { setBusy(false); }
  };
  return { busy, error, saved, save, changed: () => { setSaved(false); setError(''); } };
}

function MessengerAccount() {
  const profile = useAuthStore(state => state.user!.profile);
  const [fields, setFields] = useState(() => ({ name: profile.name, nickname: profile.nickname, bio: profile.bio, phoneNumber: profile.phoneNumber ?? '' }));
  const [avatar, setAvatar] = useState<File | null>(null);
  const [preview, setPreview] = useState('');
  const [photoError, setPhotoError] = useState('');
  const state = useSaveSettings();
  const reset = () => {
    setFields({ name: profile.name, nickname: profile.nickname, bio: profile.bio, phoneNumber: profile.phoneNumber ?? '' });
    setAvatar(null); setPreview(''); setPhotoError(''); state.changed();
  };
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  const dirty = !!avatar || Object.entries(fields).some(([key, value]) => value !== (profile[key as keyof Profile] ?? ''));
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const form = new FormData();
    Object.entries(fields).forEach(([key, value]) => form.append(key, value));
    if (avatar) form.append('avatar', avatar);
    void state.save(form).then(saved => { if (!saved) return; const value = useAuthStore.getState().user?.profile; if (value) setFields({ name: value.name, nickname: value.nickname, bio: value.bio, phoneNumber: value.phoneNumber ?? '' }); setAvatar(null); setPreview(''); });
  };
  return <form className="chat-settings-form" onSubmit={submit} data-app-unsaved={dirty || state.busy} data-app-saving={state.busy}>
    <p className="chat-settings-hint">{t('messengerSettings.sharedAccount')}</p>
    <ProfilePhotoField name={fields.name} url={preview || profile.avatar} disabled={state.busy} onChange={event => {
      const file = event.target.files?.[0];
      if (file && file.size > 2 * 1024 * 1024) { setPhotoError(t('Choose an avatar smaller than 2 MB.')); event.target.value = ''; return; }
      setPhotoError(''); setAvatar(file ?? null); setPreview(file ? URL.createObjectURL(file) : ''); state.changed();
    }} />
    {photoError && <p role="alert" className="chat-settings-error">{photoError}</p>}
    <label>{t('name')}<input disabled={state.busy} required maxLength={100} autoComplete="name" value={fields.name} onChange={event => { setFields({ ...fields, name: event.target.value }); state.changed(); }} /></label>
    <label>{t('nickname')}<input disabled={state.busy} required maxLength={40} autoCapitalize="none" spellCheck={false} value={fields.nickname} onChange={event => { setFields({ ...fields, nickname: event.target.value }); state.changed(); }} /></label>
    <label>{t('profile.phone')}<input disabled={state.busy} type="tel" autoComplete="tel" maxLength={40} value={fields.phoneNumber} onChange={event => { setFields({ ...fields, phoneNumber: event.target.value }); state.changed(); }} placeholder="+998 90 123 45 67" /><small>{t('profile.phoneHint')}</small></label>
    <label>{t('Bio')}<textarea disabled={state.busy} rows={3} maxLength={1000} value={fields.bio} onChange={event => { setFields({ ...fields, bio: event.target.value }); state.changed(); }} /></label>
    <SettingsFormActions {...state} dirty={dirty} onCancel={reset} />
  </form>;
}

function MessengerPrivacy() {
  const profile = useAuthStore(state => state.user!.profile);
  const [fields, setFields] = useState(() => ({ isPublic: profile.isPublic, phoneVisibility: profile.phoneVisibility ?? 'nobody', messagePolicy: profile.messagePolicy === 'contacts' ? 'contacts' as const : 'requests' as const }));
  const state = useSaveSettings();
  const dirty = fields.isPublic !== profile.isPublic || fields.phoneVisibility !== (profile.phoneVisibility ?? 'nobody') || fields.messagePolicy !== (profile.messagePolicy === 'contacts' ? 'contacts' : 'requests');
  const reset = () => { setFields({ isPublic: profile.isPublic, phoneVisibility: profile.phoneVisibility ?? 'nobody', messagePolicy: profile.messagePolicy === 'contacts' ? 'contacts' : 'requests' }); state.changed(); };
  return <form className="chat-settings-form" data-app-unsaved={dirty || state.busy} data-app-saving={state.busy} onSubmit={event => { event.preventDefault(); void state.save(fields); }}>
    <section className="chat-settings-section"><h3 className="app-settings-title">{t('messengerSettings.messagesSection')}</h3>
    <SettingsSelect label={t('profile.messagePolicy')} value={fields.messagePolicy} disabled={state.busy}
      options={[{ value: 'requests', label: t('messengerSettings.contactsRequests') }, { value: 'contacts', label: t('profile.contactMessages') }]}
      onChange={messagePolicy => { setFields({ ...fields, messagePolicy }); state.changed(); }} />
    <p className="chat-settings-hint">{t('messengerSettings.requestHint')}</p></section>
    <section className="chat-settings-section"><h3 className="app-settings-title">{t('messengerSettings.profileSection')}</h3>
    <label className="chat-settings-toggle app-settings-toggle"><span>{t(fields.isPublic ? 'profileSettings.visible' : 'profileSettings.hidden')}<small>{t(fields.isPublic ? 'profileSettings.visibleHint' : 'profileSettings.hiddenHint')}</small></span><input disabled={state.busy} type="checkbox" role="switch" className="app-switch" checked={fields.isPublic} onChange={event => { setFields({ ...fields, isPublic: event.target.checked }); state.changed(); }} /></label></section>
    <section className="chat-settings-section"><h3 className="app-settings-title">{t('profile.phone')}</h3>
    <SettingsSelect label={t('profile.phoneVisibility')} value={fields.phoneVisibility} disabled={state.busy}
      options={[{ value: 'nobody', label: t('profile.onlyMe') }, { value: 'contacts', label: t('contacts.title') }, { value: 'everyone', label: t('profile.everyone') }]}
      onChange={phoneVisibility => { setFields({ ...fields, phoneVisibility }); state.changed(); }} />
    {!profile.phoneNumber && <p className="chat-settings-hint">{t('messengerSettings.addPhoneHint')}</p>}</section>
    <SettingsFormActions {...state} dirty={dirty} onCancel={reset} />
  </form>;
}

function MessengerBlocked() {
  const { pathname } = useLocation();
  const [editing, setEditing] = useState<ChatPerson | null>(null);
  return <div className="chat-settings-blocked">
    <ContactsPanel query="" blockedOnly onOpen={setEditing} onEdit={setEditing} />
    {editing && <ContactEditor person={editing} initiallyBlocked profilePath={`${pathname.startsWith('/chat') ? '/chat' : ''}/u/${editing.username}`} onClose={() => setEditing(null)} />}
  </div>;
}

export default function MessengerSettings({ page, onPage, appearance, onAppearance }: {
  page: MessengerSettingsPage; onPage: (page: MessengerSettingsPage) => void;
  appearance: MessengerAppearance; onAppearance: (value: MessengerAppearance) => void;
}) {
  const user = useAuthStore(state => state.user)!;
  if (page === 'account') return <MessengerAccount />;
  if (page === 'privacy') return <MessengerPrivacy />;
  if (page === 'devices') return <div className="chat-settings-devices"><ConnectedDevices /></div>;
  if (page === 'blocked') return <MessengerBlocked />;
  if (page === 'updates') return <div className="chat-settings-updates"><AppUpdateSettings /></div>;
  if (page === 'appearance') return <div className="chat-settings-form">
    <SettingsSelect label={t('messengerSettings.textSize')} value={String(appearance.fontSize)}
      options={[{ value: '14', label: t('messengerSettings.small') }, { value: '15', label: t('messengerSettings.normal') }, { value: '16', label: t('messengerSettings.large') }]}
      onChange={value => onAppearance({ ...appearance, fontSize: Number(value) as MessengerAppearance['fontSize'] })} />
    <div className="chat-settings-preview" style={{ fontSize: appearance.fontSize }}>{t('messengerSettings.preview')}</div>
    <label className="chat-settings-toggle app-settings-toggle"><span>{t('messengerSettings.animations')}<small>{t('messengerSettings.animationsHint')}</small></span><input type="checkbox" role="switch" className="app-switch" checked={appearance.animations} onChange={event => onAppearance({ ...appearance, animations: event.target.checked })} /></label>
    <p className="chat-settings-hint">{t('messengerSettings.deviceHint')}</p>
  </div>;
  const groups = [
    { title: 'messengerSettings.accountGroup', rows: [{ page: 'privacy', icon: LockKeyhole }, { page: 'devices', icon: Monitor }] },
    { title: 'messengerSettings.chatsGroup', rows: [{ page: 'appearance', icon: MessageCircle }, { page: 'blocked', icon: Ban }] },
    { title: 'profileSettings.app', rows: [{ page: 'updates', icon: Download }] },
  ] as const;
  return <>
    <button className="chat-navigation-account" type="button" onClick={() => onPage('account')}><ProfileAvatar url={user.profile.avatar} name={user.profile.name} className="h-14 w-14 rounded-2xl text-xl" /><span><strong>{user.profile.name}</strong><small>@{user.profile.nickname}</small><small className="chat-settings-edit-account">{t('messengerSettings.editAccount')}</small></span><ChevronRight size={16} aria-hidden="true" /></button>
    <nav className="chat-settings-links" aria-label={t('messengerSettings.title')}>{groups.map(group => <section className="chat-settings-group" key={group.title} aria-label={t(group.title)}><h3>{t(group.title)}</h3>{group.rows.map(({ page: destination, icon: Icon }) => <button type="button" key={destination} onClick={() => onPage(destination)}><span className="chat-settings-link-icon"><Icon size={20} /></span><span><span className="chat-settings-link-label">{t(settingsTitles[destination])}</span><small>{t(`messengerSettings.${destination}Hint`)}</small></span><ChevronRight size={15} aria-hidden="true" /></button>)}</section>)}</nav>
  </>;
}
