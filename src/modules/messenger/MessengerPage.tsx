import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { ArrowDown, ArrowLeft, Check, CheckCheck, ChevronDown, CircleAlert, Clock3, LoaderCircle, LockKeyhole, Menu, MessageCircle, MoreHorizontal, Pencil, Pin, Search, Send, Smile, UserPlus, Sticker as StickerIcon, WifiOff, X } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { useBackLayer } from '@/lib/useBackLayer';
import { formatDate, t } from '@/i18n';
import { useAuthStore } from '@/store/useAuthStore';
import { compareIds, conversationName, inboxView, personName, stickerIds, type ChatMessage, type ChatPerson, type Conversation, type StickerId } from './protocol';
import { useMessenger } from './MessengerContext';
import { localDay, selectTodayFocus, useTimerStore } from '@/store/useTimerStore';
import { flushWorkspace } from '@/lib/workspaceFlush';
import Sticker from './Sticker';
import MessageActions from './MessageActions';
import DeleteConfirmation from './DeleteConfirmation';
import RoleBadge from '@/components/ui/RoleBadge';
import ConversationActions from './ConversationActions';
import RenameConversation from './RenameConversation';
import ContactRequest from './ContactRequest';
import ProfileAvatar from '@/modules/profile/ProfileAvatar';
import { ContactEditor, ContactsPanel, NewContact } from './Contacts';
import MessengerMenu, { type MessengerSection } from './MessengerMenu';
import MessengerProfile from './MessengerProfile';
import { linkedSettingsPage, type MessengerMenuPage } from './settingsNavigation';
import { useMessengerAppearance } from './useMessengerAppearance';
import './messenger.css';

const emojis = ['😊', '😂', '❤️', '👍', '👏', '🔥', '✨', '🎉', '💯', '🤝', '🙏', '💪', '🤔', '🙌', '😍', '🙂', '👋', '✅', '🎯', '📚', '🧠', '☕', '🌱', '🍎', '😎', '🥳', '💡', '🚀', '📝', '⏰', '🌸', '🤍'];
const preview = (message: ChatMessage | null) => !message || message.deleted || message.hidden ? t('chat.start') : message.sticker ? t(`chat.sticker.${message.sticker}`) : message.body;
function messageDay(value: string) {
  const date = new Date(value);
  const today = new Date();
  const yesterday = new Date(); yesterday.setDate(today.getDate() - 1);
  if (date.toDateString() === today.toDateString()) return t('chat.today');
  if (date.toDateString() === yesterday.toDateString()) return t('chat.yesterday');
  return formatDate(date, { day: '2-digit', month: '2-digit', ...(date.getFullYear() !== today.getFullYear() ? { year: 'numeric' } : {}) });
}
function PersonAvatar({ person }: { person: ChatPerson }) {
  return person.isPublic === false ? <span aria-hidden="true" className="chat-avatar"><LockKeyhole size={18} /></span> : <ProfileAvatar url={person.avatar} name={person.name || person.username} className="chat-avatar" />;
}

function InboxNotice({ view, retry }: { view: ReturnType<typeof inboxView>; retry: () => void }) {
  if (view === 'list') return null;
  if (view === 'loading') return <div className="chat-state" role="status"><LoaderCircle size={20} className="animate-spin" aria-hidden="true" /><p>{t('chat.inboxLoading')}</p></div>;
  if (view === 'empty') return <div className="chat-state"><MessageCircle size={26} strokeWidth={1.4} aria-hidden="true" /><p>{t('chat.noConversations')}</p><span className="text-xs leading-5 text-zinc-500">{t('chat.findPerson')}</span></div>;
  if (view === 'unconfigured') return <div className="chat-state" role="status"><MessageCircle size={26} strokeWidth={1.4} aria-hidden="true" /><p>{t('chat.unconfigured')}</p><span className="max-w-60 text-xs leading-5 text-zinc-500">{t('chat.setupHint')}</span></div>;
  return <div className="chat-state" role="alert">
    {view === 'offline' ? <WifiOff size={22} strokeWidth={1.5} aria-hidden="true" /> : <CircleAlert size={22} strokeWidth={1.5} aria-hidden="true" />}
    <p>{t(view === 'offline' ? 'chat.offline' : 'chat.inboxError')}</p>
    <span className="max-w-60 text-xs leading-5 text-zinc-500">{t(view === 'offline' ? 'chat.offlineHint' : view === 'unavailable' ? 'chat.serviceUnavailableHint' : 'chat.inboxRetryHint')}</span>
    {view !== 'offline' && <button className="chat-load !my-1" onClick={retry}>{t('chat.retryLoad')}</button>}
  </div>;
}

export default function MessengerPage({ standalone = false, onInstall }: { standalone?: boolean; onInstall?: () => void }) {
  const accountId = useAuthStore(state => state.user?.id);
  return accountId ? <MessengerWorkspace key={accountId} standalone={standalone} onInstall={onInstall} /> : null;
}

function MessengerWorkspace({ standalone, onInstall }: { standalone: boolean; onInstall?: () => void }) {
  const chat = useMessenger();
  const chatRef = useRef(chat);
  useEffect(() => { chatRef.current = chat; });
  const user = useAuthStore(state => state.user)!;
  const teacher = user.role === 'TEACHER';
  const ownProfilePath = standalone ? '/chat/profile' : teacher ? '/teacher/profile' : '/profile';
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<MessengerSection>('chats');
  const [params, setParams] = useSearchParams();
  const [navigationOpen, setNavigationOpen] = useState(() => linkedSettingsPage(params.get('settings')) !== null);
  const [menuPage, setMenuPage] = useState<MessengerMenuPage>(() => linkedSettingsPage(params.get('settings')) ?? 'menu');
  const clearSettingsLink = () => {
    if (!params.has('settings')) return;
    const next = new URLSearchParams(params); next.delete('settings');
    setParams(next, { replace: true, state: window.history.state?.usr });
  };
  const closeNavigation = () => { setNavigationOpen(false); clearSettingsLink(); };
  const openNavigationPage = (page: MessengerMenuPage) => { setMenuPage(page); setNavigationOpen(true); clearSettingsLink(); };
  useEffect(() => {
    if (!params.has('settings')) return;
    const next = new URLSearchParams(params); next.delete('settings');
    setParams(next, { replace: true, state: window.history.state?.usr });
  }, [params, setParams]);
  const [appearance, setAppearance] = useMessengerAppearance(user.id);
  const [viewingProfile, setViewingProfile] = useState<ChatPerson | null>(null);
  const [addingContact, setAddingContact] = useState<'contact' | 'invite' | null>(null);
  const [editingContact, setEditingContact] = useState<{ person: ChatPerson; blocked: boolean } | null>(null);
  const profilePath = (person: ChatPerson) => `${standalone ? '/chat' : teacher ? '/teacher' : ''}/u/${person.username}`;
  const [people, setPeople] = useState<ChatPerson[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState(false);
  const [searchAttempt, setSearchAttempt] = useState(0);
  const { drafts, setDrafts } = chat;
  const [pickerTab, setPickerTab] = useState<'emoji' | 'sticker'>('sticker');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [selected, setSelected] = useState<ChatMessage | null>(null);
  const [menuAnchor, setMenuAnchor] = useState<DOMRect | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ conversationId: string; peerName: string; messageId?: string; clearHistory?: boolean } | null>(null);
  const [conversationMenu, setConversationMenu] = useState<{ id: string; anchor: DOMRect } | null>(null);
  const [renaming, setRenaming] = useState<Conversation | null>(null);
  const [editingTarget, setEditing] = useState<ChatMessage | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [localNotice, setLocalNotice] = useState('');
  const [nearBottom, setNearBottom] = useState(true);
  const [working, setWorking] = useState(false);
  const list = useRef<HTMLDivElement>(null);
  const composer = useRef<HTMLTextAreaElement>(null);
  const picker = useRef<HTMLDialogElement>(null);
  const previousThread = useRef<string | null>(null);
  const caret = useRef(0);
  const selectionEnd = useRef(0);
  const conversation = chat.conversations.find(row => row.id === chat.activeId);
  const rows = chat.messages[chat.activeId ?? ''] ?? [];
  const visibleRows = rows.filter(message => !message.deleted && !message.hidden);
  const inboxRows = chat.conversations.filter(row => row.listed !== false);
  const requestRows = chat.conversations.filter(row => row.requestStatus === 'incoming' || row.requestStatus === 'outgoing');
  const menuConversation = chat.conversations.find(row => row.id === conversationMenu?.id);
  const pending = chat.pending.filter(row => row.conversationId === chat.activeId);
  const draft = drafts[chat.activeId ?? ''] ?? '';
  const editing = editingTarget && editingTarget.conversationId === chat.activeId && !chat.messages[editingTarget.conversationId]?.some(message => message.id === editingTarget.id && message.deleted) ? editingTarget : null;
  const composerText = editing ? editDraft : draft;
  const todayFocus = useTimerStore(selectTodayFocus);
  const focusData = { day: localDay(), focusSeconds: todayFocus.focusSeconds, sessions: todayFocus.completedSessions };
  const lastId = rows.at(-1)?.id;
  const connected = (chat.status === 'connected' || chat.httpReady) && navigator.onLine && !useAuthStore.getState().offlineSession;
  const offline = chat.status === 'offline';
  const inboxState = inboxView(connected ? 'connected' : chat.status, chat.inboxStatus, inboxRows.length + requestRows.length);
  const connectionLabel = t(chat.status === 'error' ? 'chat.unavailable' : `chat.${chat.status}`);
  const selectedCurrent = selected ? chat.messages[selected.conversationId]?.find(message => message.id === selected.id) ?? selected : null;
  const ownPerson: ChatPerson = { id: user.id, name: user.profile.name, username: user.profile.nickname, role: user.role, avatar: user.profile.avatar, isPublic: user.profile.isPublic };
  useBackLayer(!!chat.activeId, chat.back, 10);
  useBackLayer(!!editing, () => setEditing(null), 50);
  useBackLayer(pickerOpen, () => picker.current?.close(), 110);
  const sectionTitle = t(tab === 'chats' ? 'Messenger' : tab === 'contacts' ? 'contacts.title' : 'contacts.blocked');

  const setViewing = chat.setViewing;
  useEffect(() => { setViewing(true); return () => setViewing(false); }, [setViewing]);

  useEffect(() => {
    if (!connected) picker.current?.close();
  }, [connected, selectedCurrent?.deleted]);

  useEffect(() => {
    const term = query.trim();
    if (!term || tab !== 'chats') return;
    let cancelled = false;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setSearching(true); setSearchError(false);
      void chatRef.current.search(term, controller.signal).then(result => { if (!cancelled) setPeople(result.users); })
        .catch(() => { if (!cancelled) { setPeople([]); setSearchError(true); } })
        .finally(() => { if (!cancelled) setSearching(false); });
    }, 300);
    return () => { cancelled = true; clearTimeout(timer); controller.abort(); };
  }, [query, connected, offline, searchAttempt, tab]);

  useEffect(() => {
    const element = list.current;
    if (!element || chat.loading) return;
    const changed = previousThread.current !== chat.activeId;
    if (changed || nearBottom) {
      element.scrollTo({ top: element.scrollHeight, behavior: changed || window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
    }
    previousThread.current = chat.activeId;
  }, [lastId, pending.length, chat.activeId, chat.loading, nearBottom]);

  useEffect(() => {
    const mark = () => {
      if (chat.activeId && lastId && nearBottom && !chat.loading) chatRef.current.read(chat.activeId, lastId);
    };
    mark(); document.addEventListener('visibilitychange', mark);
    return () => document.removeEventListener('visibilitychange', mark);
  }, [chat.activeId, lastId, nearBottom, chat.loading, connected]);

  useLayoutEffect(() => {
    const element = composer.current;
    if (!element) return;
    let width = element.clientWidth;
    const resize = () => {
      const style = getComputedStyle(element);
      const borders = parseFloat(style.borderTopWidth) + parseFloat(style.borderBottomWidth);
      const maximum = parseFloat(style.lineHeight) * 3 + parseFloat(style.paddingTop) + parseFloat(style.paddingBottom) + borders;
      element.style.height = 'auto';
      const height = element.scrollHeight + borders;
      element.style.height = `${Math.min(height, maximum)}px`;
      element.style.overflowY = height > maximum ? 'auto' : 'hidden';
    };
    resize();
    const observer = new ResizeObserver(() => { if (element.clientWidth !== width) { width = element.clientWidth; resize(); } });
    observer.observe(element); return () => observer.disconnect();
  }, [composerText, chat.activeId]);

  async function send(sticker: StickerId | '' = '') {
    if (!chat.activeId || !conversation || conversation.canSend === false || (editing && !connected) || working || (!sticker && !composerText.trim())) return;
    if (editing) {
      if (sticker) return;
      setWorking(true); const saved = await chat.edit(editing, editDraft.trim()); setWorking(false);
      if (saved) setEditing(null);
      return;
    }
    let sharedFocus = focusData;
    if (sticker === 'focus-score') {
      setWorking(true);
      try { await flushWorkspace(); } catch { setLocalNotice(t('chat.focusSyncError')); setWorking(false); return; }
      const day = localDay(), total = useTimerStore.getState().dailyTotals[day];
      sharedFocus = { day, focusSeconds: total?.focusSeconds ?? 0, sessions: total?.completedSessions ?? 0 };
      setWorking(false);
    }
    setWorking(true);
    const queued = await chat.send({ clientId: crypto.randomUUID(), conversationId: chat.activeId, body: sticker ? '' : draft.trim(), sticker, createdAt: new Date().toISOString(), failed: false, ...(sticker === 'focus-score' ? { day: sharedFocus.day, stickerData: sharedFocus } : {}) });
    setWorking(false);
    if (!queued) return;
    if (!sticker) setDrafts(previous => ({ ...previous, [chat.activeId!]: '' }));
    setNearBottom(true); picker.current?.close();
  }
  function showActions(message: ChatMessage, button: HTMLElement) {
    setMenuAnchor(button.getBoundingClientRect()); setSelected(message);
  }
  function showConversationMenu(row: Conversation, anchor: DOMRect) {
    setSelected(null); setConversationMenu({ id: row.id, anchor });
  }
  async function act(action: 'pin' | 'delete', unpin = false) {
    if (!selected || working) return;
    setWorking(true);
    await chat.messageAction(action, selected.conversationId, unpin ? null : selected.id);
    setWorking(false); setSelected(null);
  }
  const errorKey = chat.error === 'request_cooldown' ? 'chat.requestCooldown' : chat.error === 'request_required' || chat.error === 'request_pending' ? 'chat.requestApprovalHint' : chat.error === 'rate_limited' ? 'chat.rateLimited' : chat.error === 'forbidden' ? 'chat.forbidden' : chat.error === 'not_found' ? 'chat.notFound' : chat.error === 'conflict' ? 'chat.editConflict' : chat.error === 'storage_unavailable' ? 'chat.storageUnavailable' : chat.error === 'outbox_full' ? 'chat.outboxFull' : 'chat.error';
  const openErrorKey = chat.openError === 'offline' ? 'chat.offline' : chat.openError === 'setup_required' ? 'chat.unconfigured' : chat.openError === 'unauthorized' ? 'chat.sessionExpired' : chat.openError === 'timeout' ? 'chat.openTimeout' : chat.openError === 'broker_unavailable' ? 'chat.serviceUnavailableHint' : chat.openError === 'not_found' ? 'chat.notFound' : chat.openError === 'rate_limited' ? 'chat.rateLimited' : 'chat.openError';

  return <div className={`chat-shell ${chat.activeId ? 'chat-thread-open' : ''}`} data-chat-motion={appearance.animations ? 'full' : 'reduced'} style={{ '--chat-font-size': `${appearance.fontSize}px` } as CSSProperties} data-app-unsaved={Object.values(drafts).some(value => !!value) || !!editing || chat.pending.length > 0}>
    <aside className="chat-inbox" aria-label={t('chat.conversations')}>
      <header className="chat-inbox-header">
        <div className="chat-inbox-toolbar"><button type="button" className="chat-icon-button" aria-label={t('chat.navigation')} aria-haspopup="dialog" aria-expanded={navigationOpen} onClick={() => openNavigationPage('menu')}><Menu size={22} /></button><h1>{sectionTitle}</h1><button type="button" className="chat-icon-button chat-invite-button" aria-label={t('chat.invitePeople')} title={t('chat.invitePeople')} onClick={() => setAddingContact('invite')}><UserPlus size={20} /></button></div>
        <label className="chat-search"><Search size={16} strokeWidth={1.7} aria-hidden="true" /><input value={query} maxLength={41} onChange={event => { setQuery(event.target.value); setPeople([]); setSearching(!!event.target.value.trim()); setSearchError(false); }} placeholder={t(tab === 'chats' ? 'chat.search' : 'contacts.search')} aria-label={t(tab === 'chats' ? 'chat.search' : 'contacts.search')} autoComplete="off" autoCapitalize="none" spellCheck={false} />{query && <button aria-label={t('chat.clearSearch')} onClick={() => setQuery('')}><X size={16} /></button>}</label>
      </header>
      {tab !== 'chats' && <button type="button" className="chat-section-back" onClick={() => { setTab('chats'); setQuery(''); }}><ArrowLeft size={15} />{t('chat.back')}</button>}
      {chat.openError && <div className="chat-open-notice is-error" role="alert"><div className="min-w-0 flex-1"><p>{t(openErrorKey)}</p>{chat.openError !== 'offline' && <button className="mt-2 text-accent-soft" onClick={chat.retryOpen}>{t('chat.retryLoad')}</button>}</div><button className="chat-icon-button" onClick={chat.clearOpenError} aria-label={t('chat.dismiss')}><X size={16} /></button></div>}
      <div key={tab} className="chat-inbox-scroll scrollbar-thin">
        {tab !== 'chats' ? <ContactsPanel query={query} blockedOnly={tab === 'blocked'} onOpen={person => { setTab('chats'); setQuery(''); void chat.open(person.id); }} onEdit={(person, blocked) => setEditingContact({ person, blocked })} /> : query.trim() ? <>
          <p className="chat-section-label">{t('chat.searchResults')}</p>
          {searching ? <div className="chat-state" role="status"><LoaderCircle size={20} className="animate-spin" /><span>{t('chat.searching')}</span></div> : searchError ? <div className="chat-state" role="alert"><Search size={22} /><p>{t(offline ? 'chat.offline' : 'chat.searchError')}</p>{!offline && <button className="chat-load !my-1" onClick={() => { setSearching(true); setSearchAttempt(attempt => attempt + 1); }}>{t('chat.retryLoad')}</button>}</div> : people.length ? people.map(person => {
            return <button key={person.id} className="chat-person" aria-busy={chat.openingPeerId === person.id} onClick={() => { setNearBottom(true); void chat.open(person.id); }}><PersonAvatar person={person} /><span className="min-w-0 flex-1 text-left"><span className="flex min-w-0 items-center gap-2"><span className="truncate text-sm font-medium">{personName(person)}</span><RoleBadge role={person.role} /></span><span className="mt-1 block truncate text-xs text-zinc-500">{person.isPublic === false ? t('chat.privateAccount') : `@${person.username}`}</span></span>{chat.openingPeerId === person.id ? <LoaderCircle size={16} className="shrink-0 animate-spin" aria-label={t('chat.opening')} /> : <MessageCircle size={16} className="text-zinc-500" />}</button>;
          }) : <div className="chat-state"><Search size={22} /><p>{t('chat.noUsers')}</p></div>}
          <p className="px-5 pb-5 text-xs leading-5 text-zinc-600">{t('chat.publicSearch')}</p>
        </> : <>
          {requestRows.length > 0 && <><p className="chat-section-label">{t('chat.requests')}</p>{requestRows.map(row => <button key={`request-${row.id}`} className="chat-person chat-request-row" onClick={() => void chat.open(row.peer.id)}><PersonAvatar person={row.peer} /><span className="min-w-0 flex-1 text-left"><strong className="block truncate text-sm font-medium">{conversationName(row)}</strong><span className="mt-1 block text-xs text-zinc-500">{t(row.requestStatus === 'incoming' ? 'chat.requestIncoming' : 'chat.requestSent')}</span></span>{row.requestStatus === 'incoming' && <span className="h-2 w-2 rounded-full bg-blue-400" />}</button>)}</>}
          <p className="chat-section-label">{t('chat.conversations')}</p>
          <InboxNotice view={inboxState} retry={chat.retry} />
          {inboxRows.map(row => <div key={row.id} className={`chat-inbox-row ${row.id === chat.activeId ? 'is-active' : ''}`} onContextMenu={event => { event.preventDefault(); showConversationMenu(row, new DOMRect(event.clientX, event.clientY, 0, 0)); }}>
            <button className="chat-person" onClick={() => { setNearBottom(true); void chat.open(row.peer.id); }} aria-busy={chat.openingPeerId === row.peer.id}>
              <PersonAvatar person={row.peer} /><span className="min-w-0 flex-1 text-left"><span className="flex items-center gap-2"><span className="min-w-0 flex-1 truncate text-sm font-medium">{conversationName(row)}</span>{row.pinned && <Pin size={11} className="shrink-0 text-zinc-500" />}{row.peer.role === 'TEACHER' && <RoleBadge role={row.peer.role} />}</span><span className="mt-1 flex items-center gap-2"><span className={`min-w-0 flex-1 truncate text-xs ${row.unread ? 'text-zinc-200' : 'text-zinc-500'}`}>{preview(row.lastMessage)}</span>{row.unread && <span aria-label={t('chat.unread')} className="h-2 w-2 shrink-0 rounded-full bg-blue-400" />}</span></span>
              {chat.openingPeerId === row.peer.id && <LoaderCircle size={15} className="shrink-0 animate-spin" aria-label={t('chat.opening')} />}
            </button><div className="chat-inbox-row-tools"><time>{row.lastMessage && formatDate(row.updatedAt, { hour: '2-digit', minute: '2-digit' })}</time><button className="chat-icon-button" aria-label={t('chat.conversationActions')} aria-haspopup="menu" onClick={event => showConversationMenu(row, event.currentTarget.getBoundingClientRect())}><MoreHorizontal size={17} /></button></div>
          </div>)}
          {chat.inboxCursor && <button className="chat-load" onClick={() => void chat.moreInbox()} disabled={offline}>{t('chat.moreConversations')}</button>}
        </>}
      </div>
      {!connected && chat.conversations.length > 0 && <div className="chat-connection" role="status"><span className="chat-status-dot" />{connectionLabel}{chat.status !== 'offline' && chat.status !== 'unconfigured' && <button className="ml-auto text-accent-soft" onClick={chat.retry}><span>{t('chat.retryLoad')}</span></button>}</div>}
    </aside>

    <section className="chat-thread" aria-label={t('chat.thread')}>
      {chat.activeId ? <>
        <header className="chat-thread-header"><button className="chat-icon-button chat-back-button" onClick={chat.back} aria-label={t('chat.back')}><ArrowLeft size={21} /></button>{conversation ? <button type="button" onClick={() => setViewingProfile(conversation.peer)} aria-label={`${t('chat.viewProfile')} — ${conversationName(conversation)}`} aria-haspopup="dialog" className="chat-thread-person"><PersonAvatar person={conversation.peer} /><span className="min-w-0 flex-1"><span className="flex min-w-0 items-center gap-2 text-sm font-semibold"><span className="truncate">{conversationName(conversation)}</span><RoleBadge role={conversation.peer.role} /></span><span className="mt-0.5 block text-xs text-zinc-500">@{conversation.peer.username}</span></span></button> : <h2 className="min-w-0 flex-1 text-sm font-semibold">{t('chat.thread')}</h2>}{conversation && <button className="chat-icon-button" aria-label={t('chat.conversationActions')} aria-haspopup="menu" onClick={event => showConversationMenu(conversation, event.currentTarget.getBoundingClientRect())}><MoreHorizontal size={21} /></button>}{!connected && <span className="chat-thread-status" role="status" aria-label={connectionLabel}><WifiOff size={14} /><span>{connectionLabel}</span></span>}</header>
        {conversation?.pinnedMessage && <div className="chat-pinned"><Pin size={16} aria-hidden="true" /><div className="min-w-0 flex-1"><span className="block text-[11px] font-medium text-accent-soft">{t('chat.pinned')}</span><p className="mt-0.5 truncate text-xs text-zinc-300">{preview(conversation.pinnedMessage)}</p></div><button className="chat-icon-button" disabled={!connected} aria-label={t('chat.unpin')} onClick={() => void chat.messageAction('pin', chat.activeId!, null)}><X size={16} /></button></div>}
        {chat.error && <div className="chat-error" role="alert"><p>{t(errorKey)}</p><button aria-label={t('chat.dismiss')} onClick={chat.clearError}><X size={16} /></button></div>}
        {localNotice && <div className="chat-error" role="alert"><p>{localNotice}</p><button aria-label={t('chat.dismiss')} onClick={() => setLocalNotice('')}><X size={16} /></button></div>}
        <div className="chat-message-area">
          <div ref={list} className="chat-message-scroll scrollbar-thin" onScroll={event => { const el = event.currentTarget; setNearBottom(el.scrollHeight - el.scrollTop - el.clientHeight < 100); }}>
            {chat.hasMore[chat.activeId] && <button className="chat-load" disabled={chat.loading || chat.loadingMore || offline} onClick={() => {
              const before = list.current; const height = before?.scrollHeight ?? 0;
              void chat.loadMore().then(() => requestAnimationFrame(() => { if (before) before.scrollTop += before.scrollHeight - height; }));
            }}>{chat.loadingMore ? <LoaderCircle className="animate-spin" size={16} /> : <ChevronDown className="rotate-180" size={16} />}{t('chat.older')}</button>}
            {chat.loading && !visibleRows.length ? <div className="chat-history-skeleton" aria-label={t('chat.loading')} role="status"><i /><i /><i /></div> : connected && conversation?.canSend !== false && !chat.error && !visibleRows.length && !pending.length && <div className="chat-thread-empty"><button className="chat-greeting" disabled={working} aria-label={t('chat.sendGreeting')} onClick={() => void send('anor-wave')}><Sticker id="anor-wave" /></button><p>{t('chat.tapGreeting')}</p></div>}
            {visibleRows.map((message, index) => {
              const mine = message.senderId === chat.userId;
              const previous = visibleRows[index - 1];
              const newDay = !previous || new Date(previous.createdAt).toDateString() !== new Date(message.createdAt).toDateString();
              return <div key={message.id}>
                {newDay && <div className="chat-day"><span>{messageDay(message.createdAt)}</span></div>}
                <div className={`chat-message-row ${mine ? 'is-mine' : ''}`} data-message-id={message.id} onContextMenu={event => { event.preventDefault(); setConversationMenu(null); setMenuAnchor(new DOMRect(event.clientX, event.clientY, 0, 0)); setSelected(message); }}>
                  <div className={`chat-bubble ${message.sticker && !message.deleted ? 'is-sticker' : ''} ${message.deleted ? 'is-deleted' : ''}`}>
                    {message.sticker ? <><Sticker id={message.sticker} data={message.stickerData} /><span className="sr-only">{t(`chat.sticker.${message.sticker}`)}{message.sticker === 'focus-score' && ` · ${Math.floor((message.stickerData?.focusSeconds ?? 0) / 60)} ${t('chat.focusMinutes')}`}</span></> : <p className="chat-message-body">{message.body}</p>}
                    <div className="chat-message-meta">{!message.deleted && message.editedAt && <span>{t('chat.edited')}</span>}{conversation?.pinnedMessage?.id === message.id && <Pin size={11} aria-label={t('chat.pinned')} />}<time dateTime={message.createdAt}>{formatDate(message.createdAt, { hour: '2-digit', minute: '2-digit' })}</time>{mine && !message.deleted && (compareIds(conversation?.peerReadId ?? '0', message.id) >= 0 ? <CheckCheck size={14} className="text-accent-soft" aria-label={t('chat.read')} /> : <Check size={13} aria-label={t('chat.sent')} />)}</div>
                  </div>
                  {!message.deleted && <button className="chat-message-menu" aria-label={t('chat.actions')} aria-haspopup="menu" onClick={event => showActions(message, event.currentTarget)}><MoreHorizontal size={17} /></button>}
                </div>
              </div>;
            })}
            {pending.map(message => <div className="chat-message-row is-mine" key={message.clientId}><div className={`chat-bubble ${message.sticker ? 'is-sticker' : ''}`}>
              {message.sticker ? <><Sticker id={message.sticker} data={message.stickerData} /><span className="sr-only">{t(`chat.sticker.${message.sticker}`)}</span></> : <p className="chat-message-body">{message.body}</p>}
              <div className="chat-message-meta">{message.failed ? <button disabled={!connected} className="text-rose-300" onClick={() => void chat.send(message)}>{t('chat.retrySend')}</button> : <><Clock3 size={11} /><span>{t('chat.queued')}</span></>}</div>
            </div></div>)}
          </div>
          {!nearBottom && <button className="chat-jump" aria-label={t('chat.latest')} onClick={() => { setNearBottom(true); list.current?.scrollTo({ top: list.current.scrollHeight, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' }); }}><ArrowDown size={20} /></button>}
        </div>
        {editing && <div className="chat-edit-banner"><Pencil size={16} /><div><strong>{t('chat.edit')}</strong><p>{editing.body}</p></div><button className="chat-icon-button" aria-label={t('chat.cancelEdit')} onClick={() => setEditing(null)}><X size={17} /></button></div>}
        <>{conversation?.canSend === false ? conversation.blocked || conversation.canRequest === false ? <div className="chat-contact-request" role="status"><LockKeyhole size={22} /><p className="text-sm text-zinc-400">{t(conversation.blockedByMe ? 'contacts.youBlocked' : 'contacts.messagesRestricted')}</p>{conversation.blockedByMe && <button onClick={() => setEditingContact({ person: conversation.peer, blocked: true })}>{t('contacts.manage')}</button>}</div> : <ContactRequest key={conversation.id} conversation={conversation} connected={connected} onAction={(action, data) => chat.conversationAction(action, conversation.id, data)} /> : <form className="chat-composer" onSubmit={event => { event.preventDefault(); void send(); }}>
          <button type="button" className="chat-icon-button" disabled={!conversation || working} aria-label={t('chat.openPicker')} onClick={() => { caret.current = composer.current?.selectionStart ?? composerText.length; selectionEnd.current = composer.current?.selectionEnd ?? caret.current; picker.current?.showModal(); setPickerOpen(true); }}><Smile size={23} strokeWidth={1.6} /></button>
          <textarea ref={composer} aria-label={t('chat.write')} placeholder={t(offline ? 'chat.offlineQueuePlaceholder' : 'chat.write')} value={composerText} maxLength={4000} rows={1} disabled={!conversation || !!editing && !connected || working} onChange={event => editing ? setEditDraft(event.target.value) : setDrafts(previous => ({ ...previous, [chat.activeId!]: event.target.value }))} onKeyDown={event => {
            if (event.key === 'Escape' && editing) { event.preventDefault(); setEditing(null); }
            if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing && window.matchMedia('(pointer: fine)').matches) { event.preventDefault(); void send(); }
          }} />
          <button className="chat-send" disabled={!conversation || !!editing && !connected || !composerText.trim() || working} aria-label={t(editing ? 'chat.saveEdit' : 'chat.send')}>{working ? <LoaderCircle size={19} className="animate-spin" /> : editing ? <Check size={21} /> : <Send size={19} />}</button>
        </form>}</>
      </> : <div className="chat-welcome"><span className="chat-empty-icon"><MessageCircle size={32} strokeWidth={1.3} /></span><h2>{t('chat.welcome')}</h2><p>{t('chat.chooseConversation')}</p></div>}
    </section>

    <dialog ref={picker} className="chat-dialog chat-picker" aria-label={t('chat.openPicker')} onClose={() => setPickerOpen(false)} onCancel={event => { event.preventDefault(); picker.current?.close(); }} onClick={event => { if (event.target === event.currentTarget) picker.current?.close(); }}>
      <div className="chat-dialog-surface"><header className="flex items-center gap-2 border-b border-white/[0.06] p-3"><button className={`chat-picker-tab ${pickerTab === 'emoji' ? 'is-active' : ''}`} onClick={() => setPickerTab('emoji')}><Smile size={17} />{t('chat.emojis')}</button><button disabled={!!editing} className={`chat-picker-tab ${pickerTab === 'sticker' ? 'is-active' : ''}`} onClick={() => setPickerTab('sticker')}><StickerIcon size={17} />{t('chat.stickers')}</button><button className="chat-icon-button ml-auto" aria-label={t('chat.close')} onClick={() => picker.current?.close()}><X size={19} /></button></header>
        {pickerTab === 'emoji' ? <div key="emoji" className="chat-emoji-grid">{emojis.map(emoji => <button key={emoji} aria-label={emoji} onClick={() => {
          if (!chat.activeId) return;
          const at = Math.min(caret.current, composerText.length);
          const end = Math.max(at, Math.min(selectionEnd.current, composerText.length));
          const next = composerText.slice(0, at) + emoji + composerText.slice(end);
          if (next.length > 4000) return;
          if (editing) setEditDraft(next); else setDrafts(previous => ({ ...previous, [chat.activeId!]: next })); caret.current = at + emoji.length; selectionEnd.current = caret.current;
        }}>{emoji}</button>)}</div> : <div key="stickers" className="chat-sticker-panel"><button className="chat-focus-share" disabled={!connected || working} onClick={() => void send('focus-score')} aria-label={t('chat.sticker.focus-score')}><Sticker id="focus-score" small data={focusData} /><span className="chat-focus-share-copy"><strong>{t('chat.shareFocus')}</strong><span>{t('chat.focusPreview', { minutes: Math.floor(focusData.focusSeconds / 60) })}</span></span>{working ? <LoaderCircle size={17} className="animate-spin" /> : <Send size={17} />}</button><div className="chat-sticker-grid">{stickerIds.map(id => <button key={id} disabled={working || !chat.supportsSticker(id)} aria-label={t(`chat.sticker.${id}`)} title={t(`chat.sticker.${id}`)} onClick={() => void send(id)}><Sticker id={id} small /></button>)}</div>{stickerIds.some(id => !chat.supportsSticker(id)) && <p className="chat-sticker-updating" role="status">{t('chat.stickersUpdating')}</p>}</div>}
      </div>
    </dialog>
    {selectedCurrent && !selectedCurrent.deleted && menuAnchor && <MessageActions key={selectedCurrent.id} message={selectedCurrent} anchor={menuAnchor} mine={selectedCurrent.senderId === chat.userId} connected={connected && !working} pinned={conversation?.pinnedMessage?.id === selectedCurrent.id} onClose={() => setSelected(null)} onAct={act} onDelete={() => { setDeleteTarget({ conversationId: selectedCurrent.conversationId, messageId: selectedCurrent.id, peerName: conversation ? conversationName(conversation) : '' }); setSelected(null); }} onEdit={() => { setEditing(selectedCurrent); setEditDraft(selectedCurrent.body); setPickerTab('emoji'); setSelected(null); requestAnimationFrame(() => composer.current?.focus()); }} />}
    {conversationMenu && menuConversation && <ConversationActions key={menuConversation.id} conversation={menuConversation} anchor={conversationMenu.anchor} onProfile={() => { setViewingProfile(menuConversation.peer); setConversationMenu(null); }} onContact={() => { setEditingContact({ person: menuConversation.peer, blocked: !!menuConversation.blockedByMe }); setConversationMenu(null); }} connected={connected} onClose={() => setConversationMenu(null)} onRename={() => { setRenaming(menuConversation); setConversationMenu(null); }} onPin={() => { void chat.conversationAction('chatPreferences', menuConversation.id, { pinned: !menuConversation.pinned }); setConversationMenu(null); }} onClear={() => { setDeleteTarget({ conversationId: menuConversation.id, peerName: conversationName(menuConversation), clearHistory: true }); setConversationMenu(null); }} onDelete={() => { setDeleteTarget({ conversationId: menuConversation.id, peerName: conversationName(menuConversation) }); setConversationMenu(null); }} />}
    {renaming && <RenameConversation key={renaming.id} conversation={renaming} onClose={() => setRenaming(null)} onSave={alias => chat.conversationAction('chatPreferences', renaming.id, { alias })} />}
    {deleteTarget && <DeleteConfirmation peerName={deleteTarget.peerName} conversation={!deleteTarget.messageId} clearHistory={deleteTarget.clearHistory} onClose={() => setDeleteTarget(null)} onConfirm={everyone => deleteTarget.messageId ? chat.messageAction('delete', deleteTarget.conversationId, deleteTarget.messageId, everyone).then(Boolean) : chat.deleteConversation(deleteTarget.conversationId, everyone, deleteTarget.clearHistory)} />}
    <MessengerMenu open={navigationOpen} page={menuPage} onPage={openNavigationPage} appearance={appearance} onAppearance={setAppearance} section={tab} standalone={standalone} onClose={closeNavigation} onSection={section => { setTab(section); setQuery(''); if (section !== 'chats') chat.back(); closeNavigation(); }} onProfile={() => { closeNavigation(); setViewingProfile(ownPerson); }} onAddContact={() => { closeNavigation(); setAddingContact('contact'); }} onInvite={() => { closeNavigation(); setAddingContact('invite'); }} onInstall={onInstall ? () => { closeNavigation(); onInstall(); } : undefined} />
    {viewingProfile && <MessengerProfile key={`${viewingProfile.id}:${viewingProfile.username}`} person={viewingProfile} blocked={!!chat.conversations.find(row => row.peer.id === viewingProfile.id)?.blocked} profilePath={viewingProfile.id === user.id ? ownProfilePath : profilePath(viewingProfile)} onEdit={() => { setViewingProfile(null); setMenuPage('account'); setNavigationOpen(true); }} onClose={() => setViewingProfile(null)} onMessage={() => { void chat.open(viewingProfile.id); setViewingProfile(null); }} onContact={person => { setEditingContact({ person, blocked: !!chat.conversations.find(row => row.peer.id === person.id)?.blockedByMe }); setViewingProfile(null); }} />}
    {addingContact && <NewContact initialInvite={addingContact === 'invite'} search={chat.search} profilePath={profilePath} onClose={() => setAddingContact(null)} />}
    {editingContact && <ContactEditor person={editingContact.person} initiallyBlocked={editingContact.blocked} profilePath={profilePath(editingContact.person)} onClose={() => setEditingContact(null)} />}
  </div>;
}
