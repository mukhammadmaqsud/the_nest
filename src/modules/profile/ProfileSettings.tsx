import { useEffect, useLayoutEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { ArrowLeft, ArrowUpRight, ChevronRight, Link2, LockKeyhole, Monitor, Palette, Settings2, UserRound } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { t } from '@/i18n';
import { useAuthStore } from '@/store/useAuthStore';
import { useBackLayer } from '@/lib/useBackLayer';
import { pendingChatReturn } from '@/lib/chatReturn';
import { pendingProfileReturn } from '@/lib/profileSharing';
import { learningReturn } from '@/lib/learningReturn';
import { AppUpdateSettings } from '@/components/AppUpdates';
import Modal from '@/components/ui/Modal';
import AccountActions from './AccountActions';
import ConnectedDevices from './ConnectedDevices';
import ThemeSettings from './ThemeSettings';
import ProfileSettingsForm, { type EditableSection } from './ProfileSettingsForm';
import './profile-settings.css';

const settingsFields = {
  profile: ['nickname', 'name', 'bio', 'currentGoal', 'interests'],
  links: ['socials'],
  privacy: ['isPublic'],
} as const;

const sections = [
  { id: 'profile', icon: UserRound },
  { id: 'links', icon: Link2 },
  { id: 'privacy', icon: LockKeyhole },
  { id: 'appearance', icon: Palette },
  { id: 'devices', icon: Monitor },
  { id: 'app', icon: Settings2 },
] as const;
type Section = typeof sections[number]['id'];
const editable = (section: Section): section is EditableSection => section in settingsFields;

export default function ProfileSettings({ onClose }: { onClose: () => void }) {
  const user = useAuthStore(s => s.user)!;
  const updateProfile = useAuthStore(s => s.updateProfile);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [selected, setSelected] = useState<Section | null>(null);
  const [compact, setCompact] = useState(() => matchMedia('(max-width: 1023px)').matches);
  const [draft, setDraft] = useState(user.profile);
  const [avatar, setAvatar] = useState<File | null>(null);
  const [preview, setPreview] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ section: Section; error: boolean; text: string } | null>(null);
  const [pendingLeave, setPendingLeave] = useState<(() => void) | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLElement>(null);
  const focusSection = useRef<Section | null>(null);
  const active = selected ?? 'profile';
  const dirty = (section: EditableSection) => section === 'profile' && !!avatar || settingsFields[section].some(key => JSON.stringify(draft[key]) !== JSON.stringify(user.profile[key]));
  const unsaved = Object.keys(settingsFields).some(section => dirty(section as EditableSection));
  const messenger = `${pathname.startsWith('/chat') ? '/chat' : user.role === 'TEACHER' ? '/teacher/messenger' : '/app/messenger'}?settings=privacy`;

  useEffect(() => {
    const query = matchMedia('(max-width: 1023px)');
    const resize = () => setCompact(query.matches);
    query.addEventListener('change', resize);
    return () => query.removeEventListener('change', resize);
  }, []);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  useEffect(() => {
    if (!unsaved && !busy) return;
    const prevent = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', prevent);
    return () => window.removeEventListener('beforeunload', prevent);
  }, [unsaved, busy]);
  useLayoutEffect(() => {
    if (!focusSection.current) return;
    if (compact && !selected) root.current?.querySelector<HTMLButtonElement>(`[data-section="${focusSection.current}"]`)?.focus();
    else content.current?.focus({ preventScroll: true });
    root.current?.scrollTo({ top: 0 });
    focusSection.current = null;
  }, [selected, compact]);

  const choose = (section: Section | null) => {
    if (busy) return;
    focusSection.current = section ?? active;
    setSelected(section);
  };
  const leave = (action: () => void) => {
    if (busy) return false;
    if (unsaved) { setPendingLeave(() => action); return false; }
    action();
  };
  useBackLayer(true, () => leave(onClose), 10);
  useBackLayer(compact && selected !== null, () => { if (busy) return false; choose(null); }, 20);

  const photo = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setNotice({ section: 'profile', error: true, text: t('Choose an avatar smaller than 2 MB.') });
      event.target.value = '';
      return;
    }
    setAvatar(file); setPreview(URL.createObjectURL(file)); setNotice(null);
  };
  const cancel = () => {
    if (!editable(active)) return;
    setDraft(value => ({ ...value, ...Object.fromEntries(settingsFields[active].map(key => [key, user.profile[key]])) }));
    if (active === 'profile') { setAvatar(null); setPreview(''); }
    setNotice(null);
  };
  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (busy || !editable(active)) return;
    const section = active;
    setBusy(true); setNotice(null);
    try {
      if (section === 'profile') {
        const form = new FormData();
        for (const key of ['nickname', 'name', 'bio', 'currentGoal'] as const) form.append(key, draft[key]);
        form.append('interests', JSON.stringify(draft.interests.map(value => value.trim()).filter(Boolean)));
        form.append('onboardingComplete', 'true');
        if (avatar) form.append('avatar', avatar);
        await updateProfile(form);
      } else {
        await updateProfile(section === 'links' ? { socials: draft.socials } : { isPublic: draft.isPublic });
      }
      const saved = useAuthStore.getState().user;
      if (!saved || saved.id !== user.id) return;
      // Merge only this form: drafts in the other sections remain untouched.
      setDraft(value => ({ ...value, ...Object.fromEntries(settingsFields[section].map(key => [key, saved.profile[key]])), avatar: saved.profile.avatar, onboardingComplete: saved.profile.onboardingComplete }));
      if (section === 'profile') { setAvatar(null); setPreview(''); }
      setNotice({ section, error: false, text: t('profileSettings.saved') });
      if (section === 'profile' && !user.profile.onboardingComplete && !dirty('links') && !dirty('privacy')) {
        const destination = pendingChatReturn() || pendingProfileReturn() || (user.role === 'STUDENT' ? learningReturn() : null);
        if (destination) navigate(destination, { replace: true });
      }
    } catch (error) {
      setNotice({ section, error: true, text: error instanceof Error ? error.message : t('Unable to save') });
    } finally { setBusy(false); }
  };

  return <div ref={root} className="profile-settings" data-app-unsaved={unsaved || busy}>
    <div className="profile-settings-container">
      <header className="profile-settings-header">
        <h1>{t('Settings')}</h1>
        <div className="flex shrink-0 rounded-full border border-white/10 bg-white/[0.025] p-1" role="group" aria-label={t('Profile navigation')}>
          <button type="button" disabled={busy} onClick={() => leave(onClose)} aria-pressed={false} className="rounded-full px-3 py-2 text-xs text-zinc-400">{t('Profile')}</button>
          <button type="button" disabled={busy} onClick={() => choose(null)} aria-pressed className="flex items-center gap-1.5 rounded-full bg-accent-muted px-3 py-2 text-xs text-accent-soft"><Settings2 size={14} />{t('Settings')}</button>
        </div>
      </header>
      <div className="profile-settings-layout" data-detail={selected !== null}>
        <nav className="profile-settings-nav" aria-label={t('profileSettings.navigation')}>
          {sections.map(({ id, icon: Icon }) => <button key={id} type="button" data-section={id} disabled={busy} aria-current={!compact && active === id ? 'page' : undefined} onClick={() => choose(id)}>
            <Icon size={19} aria-hidden="true" /><span><span className="profile-settings-nav-label">{t(`profileSettings.${id}`)}{editable(id) && dirty(id) && <span className="profile-settings-dirty"><span className="sr-only">{t('profileSettings.unsaved')}</span></span>}</span><small>{t(`profileSettings.${id}Summary`)}</small></span><ChevronRight size={17} className="profile-settings-chevron" aria-hidden="true" />
          </button>)}
        </nav>
        <section ref={content} tabIndex={-1} className="profile-settings-content" aria-label={t(`profileSettings.${active}`)}>
          <button type="button" disabled={busy} className="profile-settings-back" onClick={() => choose(null)}><ArrowLeft size={18} aria-hidden="true" />{t('profileSettings.back')}</button>
          {notice?.section === active && <p role={notice.error ? 'alert' : 'status'} className={`profile-settings-notice ${notice.error ? 'is-error' : ''}`}>{notice.text}</p>}
          {editable(active) && <ProfileSettingsForm section={active} draft={draft} setDraft={setDraft} preview={preview} busy={busy} dirty={dirty(active)} onPhoto={photo} onSave={save} onCancel={cancel} />}
          {active === 'privacy' && <Link to={messenger} onClick={event => { event.preventDefault(); leave(() => navigate(messenger)); }} className="app-settings-section profile-settings-messenger"><span><span className="app-settings-title block">{t('messengerSettings.title')}</span><span className="app-settings-description block">{t('messengerSettings.profileHint')}</span></span><ArrowUpRight size={18} aria-hidden="true" /></Link>}
          {active === 'appearance' && <ThemeSettings />}
          {active === 'devices' && <ConnectedDevices />}
          {active === 'app' && <><AppUpdateSettings /><section className="app-settings-section"><h2 className="app-settings-title">{t('Account')}</h2><p className="profile-settings-email">{user.email}</p><AccountActions disabled={busy} warning={unsaved ? t('account.signOutUnsaved') : undefined} /></section></>}
        </section>
      </div>
    </div>
    {pendingLeave && <Modal compact title={t('profileSettings.unsaved')} onClose={() => setPendingLeave(null)}>
      <p className="text-sm leading-6 text-zinc-400">{t('profileSettings.leaveHint')}</p>
      <div className="mt-5 flex flex-wrap gap-2">
        <button type="button" data-autofocus className="app-button app-button-primary" onClick={() => setPendingLeave(null)}>{t('profileSettings.keepEditing')}</button>
        <button type="button" className="app-button app-button-secondary" onClick={() => { const action = pendingLeave; setDraft(user.profile); setAvatar(null); setPreview(''); setPendingLeave(null); action(); }}>{t('profileSettings.discard')}</button>
      </div>
    </Modal>}
  </div>;
}
