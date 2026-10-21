import { useEffect, useState } from 'react';
import { ArrowUpRight, Clock3, Globe, LoaderCircle, LockKeyhole, MessageCircle, Pencil, Phone, Target, UserRound } from 'lucide-react';
import { Link } from 'react-router-dom';
import { formatNumber, t, type TranslationKey } from '@/i18n';
import { api } from '@/lib/api';
import Modal from '@/components/ui/Modal';
import RoleBadge from '@/components/ui/RoleBadge';
import ProfileAvatar from '@/modules/profile/ProfileAvatar';
import ProfileShareActions from '@/modules/profile/ProfileShareActions';
import { useAuthStore, type Profile } from '@/store/useAuthStore';
import { useTimerStore } from '@/store/useTimerStore';
import { type ChatPerson } from './protocol';
import { profileConversation } from './profileConversation';
import { useProfileRelationship } from './useProfileRelationship';

export default function MessengerProfile({ person, profilePath, settingsPath, blocked, onClose, onMessage, onContact }: {
  person: ChatPerson; profilePath: string; settingsPath: string; blocked: boolean;
  onClose: () => void; onMessage: () => void; onContact: (person: ChatPerson) => void;
}) {
  const user = useAuthStore(state => state.user)!;
  const history = useTimerStore(state => state.history);
  const own = user.id === person.id;
  const [loaded, setLoaded] = useState<Partial<Profile> | null>(null);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (own) return;
    let alive = true;
    const controller = new AbortController();
    void api<Partial<Profile>>(`/profiles/${encodeURIComponent(person.username)}/`, { signal: controller.signal }).then(value => {
      // A renamed username may now belong to somebody else. Keep chat identity bound to its user ID.
      if (String(value.id) !== person.id) throw new Error('Profile identity changed');
      if (alive) setLoaded(value);
    }).catch(() => { if (alive) setError(true); });
    return () => { alive = false; controller.abort(); };
  }, [person.id, person.username, own, retry]);
  const profile = own ? user.profile : loaded;
  const concealed = !own && profile?.isPublic === false;
  const relationship = useProfileRelationship(person.id, concealed);
  const conversation = profileConversation(concealed, relationship);
  const name = concealed ? `@${profile?.nickname}` : profile?.name || `@${person.username}`;
  const focusSeconds = own ? history.reduce((total, row) => total + row.focusSeconds, 0) : profile?.focusSeconds ?? 0;
  return <Modal title={t(own ? 'chat.myProfile' : 'Profile')} onClose={onClose}>
    {!profile ? error ? <div className="chat-profile-state" role="alert"><p>{t('chat.profileUnavailable')}</p><button type="button" onClick={() => { setError(false); setRetry(value => value + 1); }}>{t('Retry')}</button></div> : <div className="chat-profile-state" role="status"><LoaderCircle size={24} className="animate-spin" /><p>{t('Opening profile…')}</p></div> : <>
      <div className="chat-profile-identity">
        {concealed ? <span className="chat-profile-private-avatar"><LockKeyhole size={28} /></span> : <ProfileAvatar url={profile.avatar} name={name} className="h-20 w-20 rounded-[26px] text-3xl" />}
        <h3>{name}</h3><p>@{profile.nickname}</p>
        {concealed ? <span className="chat-profile-privacy"><LockKeyhole size={12} />{t('chat.privateAccount')}</span> : <RoleBadge role={profile.role ?? null} />}
      </div>
      <div className="chat-profile-actions">
        {own ? <Link to={settingsPath} onClick={onClose} className="chat-profile-action"><Pencil size={20} />{t('Edit profile')}</Link> : <button type="button" disabled={blocked || relationship?.blocked} onClick={onMessage} className="chat-profile-action"><MessageCircle size={20} />{t(conversation.label)}</button>}
        <ProfileShareActions profile={profile} compact />
        {own ? <Link to={profilePath} onClick={onClose} className="chat-profile-action"><UserRound size={20} />{t('Profile')}</Link> : <button type="button" onClick={() => onContact({ id: person.id, username: profile.nickname ?? person.username, name: concealed ? '' : profile.name ?? '', role: concealed ? null : profile.role ?? null, avatar: concealed ? null : profile.avatar, isPublic: profile.isPublic })} className="chat-profile-action"><UserRound size={20} />{t('contacts.contact')}</button>}
      </div>
      {concealed ? <p className="chat-profile-private-hint">{t(conversation.hint)}</p> : <div className="chat-profile-details">
        {profile.phoneNumber && <section className="chat-profile-detail"><Phone size={17} /><div><span>{t('profile.phone')}</span><a href={`tel:${profile.phoneNumber}`}>{profile.phoneNumber}</a><small>{t('profile.phoneUnverified')}</small></div></section>}
        {profile.bio && <section className="chat-profile-detail"><UserRound size={17} /><div><span>{t('Bio')}</span><p>{profile.bio}</p></div></section>}
        {profile.currentGoal && <section className="chat-profile-detail"><Target size={17} /><div><span>{t(profile.role === 'TEACHER' ? 'Teaching goal' : 'Current goal')}</span><p>{profile.currentGoal}</p></div></section>}
        {!!profile.interests?.length && <div className="chat-profile-interests">{profile.interests.filter(value => value.trim()).map((value, index) => <span key={index}>{value}</span>)}</div>}
        {profile.role !== 'TEACHER' && <section className="chat-profile-detail"><Clock3 size={17} /><div><span>{t('Focus Time')}</span><p>{formatNumber(focusSeconds / 3600, { maximumFractionDigits: 1 })} {t('hoursShort')}</p></div></section>}
        {Object.entries(profile.socials ?? {}).filter(([, url]) => /^https?:\/\//i.test(url)).map(([key, url]) => <a key={key} href={url} target="_blank" rel="noopener noreferrer" className="chat-profile-social"><Globe size={17} /><span>{t(`social.${key}` as TranslationKey)}</span><ArrowUpRight size={15} /></a>)}
      </div>}
      <Link to={profilePath} onClick={onClose} className="chat-profile-full">{t('chat.fullProfile')}<ArrowUpRight size={16} /></Link>
    </>}
  </Modal>;
}
