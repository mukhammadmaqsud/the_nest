import ConnectedDevices from '@/modules/profile/ConnectedDevices';
import { useEffect, useState, type FormEvent } from 'react';
import { Ban, Check, ChevronRight, Download, LoaderCircle, LockKeyhole, MessageCircle, ShieldCheck, UserRound } from 'lucide-react';
import { t } from '@/i18n';
import { useAuthStore, type Profile } from '@/store/useAuthStore';
import ProfileAvatar from '@/modules/profile/ProfileAvatar';
import ProfilePhotoField from '@/modules/profile/ProfilePhotoField';
import { AppUpdateSettings } from '@/components/AppUpdates';
import type { MessengerAppearance } from './appearance';
import { settingsTitles, type MessengerSettingsPage } from './settingsNavigation';
import SettingsSelect from '@/components/ui/SettingsSelect';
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
  return { busy, error, saved, save, changed: () => setSaved(false) };
}

function SaveStatus({ busy, error, saved }: { busy: boolean; error: string; saved: boolean }) {
  return <><button type="submit" disabled={busy} aria-busy={busy} className="chat-settings-save app-button app-button-primary">{busy ? <LoaderCircle size={16} className="motion-safe:animate-spin" /> : <Check size={16} />}{t(busy ? 'Saving…' : 'chat.saveContact')}</button>{error && <p className="chat-settings-error" role="alert">{error}</p>}{saved && <p className="chat-settings-success" role="status">{t('messengerSettings.saved')}</p>}</>;
}

function MessengerAccount() {
  const profile = useAuthStore(state => state.user!.profile);
  const [fields, setFields] = useState(() => ({ name: profile.name, nickname: profile.nickname, bio: profile.bio, phoneNumber: profile.phoneNumber ?? '' }));
  const [avatar, setAvatar] = useState<File | null>(null);
  const [preview, setPreview] = useState('');
  const [photoError, setPhotoError] = useState('');
  const state = useSaveSettings();
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  const dirty = !!avatar || Object.entries(fields).some(([key, value]) => value !== (profile[key as keyof Profile] ?? ''));
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const form = new FormData();
    Object.entries(fields).forEach(([key, value]) => form.append(key, value));
    if (avatar) form.append('avatar', avatar);
    void state.save(form).then(saved => { if (!saved) return; const value = useAuthStore.getState().user?.profile; if (value) setFields({ name: value.name, nickname: value.nickname, bio: value.bio, phoneNumber: value.phoneNumber ?? '' }); setAvatar(null); setPreview(''); });
  };
  return <form className="chat-settings-form" onSubmit={submit} data-app-unsaved={dirty || state.busy}>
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
    <p className="chat-settings-hint">{t('messengerSettings.sharedAccount')}</p>
    <SaveStatus {...state} />
  </form>;
}

function MessengerPrivacy() {
  const profile = useAuthStore(state => state.user!.profile);
  const [fields, setFields] = useState(() => ({ isPublic: profile.isPublic, phoneVisibility: profile.phoneVisibility ?? 'nobody', messagePolicy: profile.messagePolicy === 'contacts' ? 'contacts' as const : 'requests' as const }));
  const state = useSaveSettings();
  const dirty = fields.isPublic !== profile.isPublic || fields.phoneVisibility !== (profile.phoneVisibility ?? 'nobody') || fields.messagePolicy !== (profile.messagePolicy === 'contacts' ? 'contacts' : 'requests');
  return <form className="chat-settings-form" data-app-unsaved={dirty || state.busy} onSubmit={event => { event.preventDefault(); void state.save(fields); }}>
    <div className="chat-settings-info"><ShieldCheck size={21} /><p>{t('messengerSettings.requestHint')}</p></div>
    <SettingsSelect label={t('profile.messagePolicy')} value={fields.messagePolicy} disabled={state.busy}
      options={[{ value: 'requests', label: t('messengerSettings.contactsRequests') }, { value: 'contacts', label: t('profile.contactMessages') }]}
      onChange={messagePolicy => { setFields({ ...fields, messagePolicy }); state.changed(); }} />
    <label className="chat-settings-toggle app-settings-toggle"><span>{t('Public profile')}<small>{t('messengerSettings.visibilityHint')}</small></span><input disabled={state.busy} type="checkbox" role="switch" className="app-switch" checked={fields.isPublic} onChange={event => { setFields({ ...fields, isPublic: event.target.checked }); state.changed(); }} /></label>
    <SettingsSelect label={t('profile.phoneVisibility')} value={fields.phoneVisibility} disabled={state.busy}
      options={[{ value: 'nobody', label: t('profile.onlyMe') }, { value: 'contacts', label: t('contacts.title') }, { value: 'everyone', label: t('profile.everyone') }]}
      onChange={phoneVisibility => { setFields({ ...fields, phoneVisibility }); state.changed(); }} />
    <p className="chat-settings-hint">{t('profile.privateMessagesHint')}</p>
    <SaveStatus {...state} />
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
  if (page === 'privacy') return <div className="chat-settings-privacy"><MessengerPrivacy /><ConnectedDevices /></div>;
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
  const groups = [[{ page: 'account', icon: UserRound }, { page: 'privacy', icon: LockKeyhole }, { page: 'appearance', icon: MessageCircle }], [{ page: 'blocked', icon: Ban }, { page: 'updates', icon: Download }]] as const;
  return <>
    <button className="chat-navigation-account" type="button" onClick={() => onPage('account')}><ProfileAvatar url={user.profile.avatar} name={user.profile.name} className="h-14 w-14 rounded-2xl text-xl" /><span><strong>{user.profile.name}</strong>{user.profile.phoneNumber && <small className="chat-settings-phone">{user.profile.phoneNumber}</small>}<small>@{user.profile.nickname}</small></span><ChevronRight size={16} aria-hidden="true" /></button>
    <nav className="chat-settings-links" aria-label={t('messengerSettings.title')}>{groups.map((rows, index) => <div className="chat-settings-group" key={index}>{rows.map(({ page: destination, icon: Icon }) => <button type="button" key={destination} onClick={() => onPage(destination)}><span className="chat-settings-link-icon"><Icon size={18} /></span><span>{t(settingsTitles[destination])}</span><ChevronRight size={15} aria-hidden="true" /></button>)}</div>)}</nav>
  </>;
}
