import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ArrowLeft, Ban, Check, LoaderCircle, MessageCircle, MoreHorizontal, Search, Star, Trash2, UserPlus, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { api, ApiError } from '@/lib/api';
import { t } from '@/i18n';
import SettingsPanel from '@/components/ui/SettingsPanel';
import ProfileAvatar from '@/modules/profile/ProfileAvatar';
import { personName, type ChatPerson } from './protocol';
import { smsInviteUrl } from '@/lib/smsInvite';

type Contact = { user: ChatPerson; label: string; favorite: boolean; blocked: boolean };
const changed = () => window.dispatchEvent(new Event('anordesk-contacts-changed'));
const field = 'app-field mt-2';
const button = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-xs font-medium disabled:opacity-40';

export function ContactEditor({ person, profilePath, onClose, initiallyBlocked = false }: { person: ChatPerson; profilePath: string; onClose: () => void; initiallyBlocked?: boolean }) {
  const [label, setLabel] = useState('');
  const [favorite, setFavorite] = useState(false);
  const [initial, setInitial] = useState({ label: '', favorite: false });
  const [blocked, setBlocked] = useState(initiallyBlocked);
  const [saved, setSaved] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [confirmBlock, setConfirmBlock] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    let alive = true;
    const controller = new AbortController();
    const contact = api<Contact>(`/messenger/contacts/${person.id}/`, { signal: controller.signal }).catch(failure => { if (failure instanceof ApiError && failure.status === 404) return null; throw failure; });
    void Promise.all([contact, api<{ blocked: boolean }>(`/messenger/blocks/${person.id}/`, { signal: controller.signal })]).then(([value, state]) => { if (alive) { setBlocked(state.blocked); if (value) { setSaved(true); setLabel(value.label); setFavorite(value.favorite); setInitial({ label: value.label, favorite: value.favorite }); } } }).catch(failure => { if (alive) setError(failure.message); }).finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; controller.abort(); };
  }, [person.id]);
  const act = async (action: 'save' | 'delete' | 'block') => {
    setBusy(true); setError('');
    try {
      if (action === 'save') await api('/messenger/contacts/', { method: 'POST', body: JSON.stringify({ userId: person.id, label, favorite }) });
      else if (action === 'delete') await api(`/messenger/contacts/${person.id}/`, { method: 'DELETE' });
      else await api(`/messenger/blocks/${person.id}/`, { method: blocked ? 'DELETE' : 'PUT' });
      changed(); onClose();
    } catch (failure) { setError(failure instanceof Error ? failure.message : t('error.generic')); }
    finally { setBusy(false); }
  };
  return <SettingsPanel title={t('contacts.contact')} onClose={() => { if (!busy) onClose(); }}>
    <div className="flex items-center gap-3"><ProfileAvatar url={person.isPublic === false ? null : person.avatar} name={personName(person)} className="h-14 w-14 rounded-2xl text-xl" /><div className="min-w-0"><strong className="block truncate text-base">{personName(person)}</strong><Link to={profilePath} onClick={onClose} className="mt-1 block text-xs text-accent-soft">@{person.username} · {t('chat.viewProfile')}</Link></div></div>
    {error && <p role="alert" className="mt-4 text-xs leading-6 text-rose-300">{error}</p>}
    {loading ? <p role="status" className="mt-6 flex gap-2 text-sm text-zinc-400"><LoaderCircle size={18} className="animate-spin" />{t('contacts.loading')}</p> : <>
      <form data-app-unsaved={label !== initial.label || favorite !== initial.favorite} data-app-saving={busy} onSubmit={(event: FormEvent) => { event.preventDefault(); void act('save'); }} className="mt-6 space-y-5">
        <label className="block text-xs text-zinc-400">{t('contacts.label')}<input disabled={busy} value={label} maxLength={100} onChange={event => setLabel(event.target.value)} placeholder={personName(person)} className={field} /><span className="mt-2 block text-[11px] leading-5 text-zinc-500">{t('contacts.labelHint')}</span></label>
        <label className="flex min-h-11 items-center gap-3 text-sm text-zinc-300"><input disabled={busy} type="checkbox" checked={favorite} onChange={event => setFavorite(event.target.checked)} className="h-4 w-4 accent-[var(--accent)]" /><Star size={16} />{t('contacts.favorite')}</label>
        <p className="text-xs leading-6 text-zinc-500">{t('contacts.privacyHint')}</p>
        <div className="flex flex-wrap gap-2"><button disabled={busy} type="submit" className={`${button} bg-accent text-accent-foreground`}><Check size={16} />{t(busy ? 'Saving…' : 'contacts.save')}</button>{saved && <button disabled={busy} type="button" className={`${button} border border-white/10 text-zinc-400`} onClick={() => void act('delete')}><Trash2 size={15} />{t('contacts.remove')}</button>}</div>
      </form>
      <div className="mt-6 border-t border-white/10 pt-5">{confirmBlock && !blocked && <p className="mb-3 text-xs leading-6 text-zinc-400">{t('contacts.blockHint')}</p>}<button disabled={busy} type="button" onClick={() => { if (!blocked && !confirmBlock) setConfirmBlock(true); else void act('block'); }} className={`${button} bg-rose-400/5 text-rose-300`}><Ban size={16} />{t(blocked ? 'contacts.unblock' : confirmBlock ? 'contacts.confirmBlock' : 'contacts.block')}</button></div>
    </>}
  </SettingsPanel>;
}

export function NewContact({ search, profilePath, onClose, initialInvite = false }: { search: (query: string, signal?: AbortSignal) => Promise<{ users: ChatPerson[] }>; profilePath: (person: ChatPerson) => string; onClose: () => void; initialInvite?: boolean }) {
  const [invite, setInvite] = useState(initialInvite);
  const [phone, setPhone] = useState('');
  const [query, setQuery] = useState('');
  const [people, setPeople] = useState<ChatPerson[]>([]);
  const [selected, setSelected] = useState<ChatPerson | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!query.trim() || invite) return;
    let alive = true;
    const controller = new AbortController();
    const timer = setTimeout(() => { setLoading(true); setError(''); void search(query.trim(), controller.signal).then(result => { if (alive) setPeople(result.users); }).catch(failure => { if (alive) setError(failure.message); }).finally(() => { if (alive) setLoading(false); }); }, 300);
    return () => { alive = false; controller.abort(); clearTimeout(timer); };
  }, [query, search, invite]);
  if (selected) return <ContactEditor person={selected} profilePath={profilePath(selected)} onClose={onClose} />;
  const text = t('contacts.inviteText', { url: new URL('/', window.location.origin).href });
  const sms = phone.trim() ? smsInviteUrl(phone, text) : null;
  return <SettingsPanel title={t(invite ? 'contacts.invite' : 'contacts.add')} onClose={onClose}>{invite ? <>
    <button type="button" className="mb-5 flex min-h-11 items-center gap-2 text-xs text-zinc-400" onClick={() => setInvite(false)}><ArrowLeft size={16} />{t('contacts.username')}</button>
    <label className="block text-xs text-zinc-400">{t('contacts.invitePhone')}<input type="tel" value={phone} maxLength={40} onChange={event => setPhone(event.target.value)} placeholder="+998 90 123 45 67" className={field} /></label>
    {phone.trim() && !sms && <p className="mt-2 text-xs text-rose-300">{t('profile.phoneInvalid')}</p>}
    <p className="mt-4 text-xs leading-6 text-zinc-400">{t('contacts.smsHint')}</p>
    <p className="mt-4 break-words rounded-2xl border border-white/10 bg-black/20 p-4 text-sm leading-7 text-zinc-300">{text}</p>
    {sms ? <a href={sms} className={`${button} mt-5 bg-accent text-accent-foreground`}><MessageCircle size={16} />{t('contacts.openSms')}</a> : <button disabled type="button" className={`${button} mt-5 bg-accent text-accent-foreground`}><MessageCircle size={16} />{t('contacts.openSms')}</button>}
  </> : <><label className="text-xs text-zinc-400">{t('contacts.username')}<input value={query} maxLength={41} onChange={event => { setQuery(event.target.value); setPeople([]); setLoading(false); }} autoCapitalize="none" autoComplete="off" spellCheck={false} placeholder="@username" className={field} /></label><p className="mt-3 text-xs leading-6 text-zinc-500">{t('contacts.findHint')}</p>{loading && <p role="status" className="mt-5 text-xs text-zinc-400">{t('chat.searching')}</p>}{error && <p role="alert" className="mt-4 text-xs text-rose-300">{error}</p>}<div className="mt-4 max-h-64 overflow-y-auto">{people.map(person => <button type="button" key={person.id} className="chat-person" onClick={() => setSelected(person)}><ProfileAvatar url={person.isPublic === false ? null : person.avatar} name={personName(person)} className="h-10 w-10 rounded-xl" /><span className="min-w-0 flex-1 text-left"><strong className="block truncate text-sm">{personName(person)}</strong><span className="mt-1 block text-xs text-zinc-500">@{person.username}</span></span><UserPlus size={17} /></button>)}</div><div className="mt-5 border-t border-white/10 pt-4"><button type="button" onClick={() => setInvite(true)} className={`${button} bg-white/5 text-accent-soft`}><MessageCircle size={17} />{t('contacts.invite')}</button></div></>}</SettingsPanel>;
}

export function ContactsPanel({ query, blockedOnly, onOpen, onEdit }: { query: string; blockedOnly: boolean; onOpen: (person: ChatPerson) => void; onEdit: (person: ChatPerson, blocked: boolean) => void }) {
  const [rows, setRows] = useState<Contact[]>([]);
  const [next, setNext] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [more, setMore] = useState(false);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  useEffect(() => { const reload = () => setRetry(value => value + 1); window.addEventListener('anordesk-contacts-changed', reload); return () => window.removeEventListener('anordesk-contacts-changed', reload); }, []);
  const fetchRows = useCallback(async (cursor: number, signal?: AbortSignal) => {
    if (blockedOnly) {
      const value = await api<{ users: ChatPerson[]; next: number | null }>(`/messenger/blocks/?cursor=${cursor}`, { signal });
      return { contacts: value.users.map(user => ({ user, label: '', favorite: false, blocked: true })), next: value.next };
    }
    return api<{ contacts: Contact[]; next: number | null }>(`/messenger/contacts/?${new URLSearchParams({ q: query, cursor: String(cursor) })}`, { signal });
  }, [blockedOnly, query]);
  useEffect(() => {
    let alive = true;
    const controller = new AbortController();
    const timer = setTimeout(() => { setLoading(true); setError(''); void fetchRows(0, controller.signal).then(value => { if (alive) { setRows(value.contacts); setNext(value.next); } }).catch(failure => { if (alive) setError(failure.message); }).finally(() => { if (alive) setLoading(false); }); }, 200);
    return () => { alive = false; controller.abort(); clearTimeout(timer); };
  }, [fetchRows, retry]);
  const loadMore = async () => { if (next === null) return; setMore(true); try { const value = await fetchRows(next); setRows(previous => [...previous, ...value.contacts.filter(row => !previous.some(item => item.user.id === row.user.id))]); setNext(value.next); } catch (failure) { setError(failure instanceof Error ? failure.message : t('error.generic')); } finally { setMore(false); } };
  const visible = blockedOnly && query ? rows.filter(row => row.user.username.includes(query.toLowerCase()) || row.label.toLowerCase().includes(query.toLowerCase())) : rows;
  return <><p className="chat-section-label">{t(blockedOnly ? 'contacts.blocked' : 'contacts.title')}</p>{loading ? <div className="chat-state" role="status"><LoaderCircle size={22} className="animate-spin" /><p>{t('contacts.loading')}</p></div> : <>{error && <div className="chat-state" role="alert"><p>{error}</p><button onClick={() => setRetry(value => value + 1)}>{t('Retry')}</button></div>}{!visible.length && !error && <div className="chat-state"><Users size={25} /><p>{t(blockedOnly ? 'contacts.noBlocked' : 'contacts.empty')}</p>{!blockedOnly && <span className="text-xs leading-6 text-zinc-500">{t('contacts.emptyHint')}</span>}</div>}{visible.map(row => <div className="chat-inbox-row" key={row.user.id}><button className="chat-person" disabled={row.blocked} onClick={() => onOpen(row.user)}><ProfileAvatar url={row.user.isPublic === false ? null : row.user.avatar} name={row.label || personName(row.user)} className="chat-avatar" /><span className="min-w-0 flex-1 text-left"><span className="flex items-center gap-2"><strong className="truncate text-sm font-medium">{row.label || personName(row.user)}</strong>{row.favorite && <Star size={12} className="shrink-0 text-amber-300" />}</span><span className="mt-1 block text-xs text-zinc-500">{row.blocked ? t('contacts.blockedAccount') : `@${row.user.username}`}</span></span></button><button type="button" aria-label={t('contacts.manage')} className="chat-icon-button" onClick={() => onEdit(row.user, row.blocked)}><MoreHorizontal size={17} /></button></div>)}{next !== null && <button disabled={more} className="chat-load" onClick={() => void loadMore()}>{more ? <LoaderCircle size={16} className="animate-spin" /> : <Search size={16} />}{t('contacts.more')}</button>}</>}</>;
}
