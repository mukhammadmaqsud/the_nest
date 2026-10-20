import { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, Check, CheckCheck, ChevronDown, CircleAlert, LoaderCircle, MessageCircle, MoreHorizontal, Pin, Search, Send, Smile, Sticker as StickerIcon, Trash2, WifiOff, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { formatDate, t } from '@/i18n';
import { useAuthStore } from '@/store/useAuthStore';
import { compareIds, inboxView, stickerIds, type ChatMessage, type ChatPerson, type StickerId } from './protocol';
import { useMessenger } from './useMessenger';
import Sticker from './Sticker';
import './messenger.css';

const emojis = ['😊', '😂', '❤️', '👍', '👏', '🔥', '✨', '🎉', '💯', '🤝', '🙏', '💪', '🤔', '🙌', '😍', '🙂', '👋', '✅', '🎯', '📚', '🧠', '☕', '🌱', '🍎', '😎', '🥳', '💡', '🚀', '📝', '⏰', '🌸', '🤍'];
const preview = (message: ChatMessage | null) => !message ? t('chat.start') : message.deleted ? t('chat.deleted') : message.sticker ? t(`chat.sticker.${message.sticker}`) : message.body;
function messageDay(value: string) {
  const date = new Date(value);
  const today = new Date();
  const yesterday = new Date(); yesterday.setDate(today.getDate() - 1);
  if (date.toDateString() === today.toDateString()) return t('chat.today');
  if (date.toDateString() === yesterday.toDateString()) return t('chat.yesterday');
  return formatDate(date, { day: '2-digit', month: '2-digit', ...(date.getFullYear() !== today.getFullYear() ? { year: 'numeric' } : {}) });
}
function PersonAvatar({ person }: { person: ChatPerson }) {
  return <span aria-hidden="true" className="chat-avatar">{Array.from(person.name || person.username)[0]?.toUpperCase()}</span>;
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

export default function MessengerPage() {
  const accountId = useAuthStore(state => state.user?.id);
  return accountId ? <MessengerWorkspace key={accountId} /> : null;
}

function MessengerWorkspace() {
  const chat = useMessenger();
  const chatRef = useRef(chat);
  useEffect(() => { chatRef.current = chat; });
  const teacher = useAuthStore(state => state.user?.role === 'TEACHER');
  const [query, setQuery] = useState('');
  const [people, setPeople] = useState<ChatPerson[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState(false);
  const [searchAttempt, setSearchAttempt] = useState(0);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [pickerTab, setPickerTab] = useState<'emoji' | 'sticker'>('emoji');
  const [selected, setSelected] = useState<ChatMessage | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [nearBottom, setNearBottom] = useState(true);
  const [working, setWorking] = useState(false);
  const list = useRef<HTMLDivElement>(null);
  const composer = useRef<HTMLTextAreaElement>(null);
  const picker = useRef<HTMLDialogElement>(null);
  const actions = useRef<HTMLDialogElement>(null);
  const previousThread = useRef<string | null>(null);
  const caret = useRef(0);
  const selectionEnd = useRef(0);
  const conversation = chat.conversations.find(row => row.id === chat.activeId);
  const rows = chat.messages[chat.activeId ?? ''] ?? [];
  const pending = chat.pending.filter(row => row.conversationId === chat.activeId);
  const draft = drafts[chat.activeId ?? ''] ?? '';
  const lastId = rows.at(-1)?.id;
  const connected = chat.status === 'connected';
  const offline = chat.status === 'offline';
  const inboxState = inboxView(chat.status, chat.inboxStatus, chat.conversations.length);
  const connectionLabel = t(chat.status === 'error' ? 'chat.unavailable' : `chat.${chat.status}`);
  const selectedCurrent = selected ? chat.messages[selected.conversationId]?.find(message => message.id === selected.id) ?? selected : null;

  useEffect(() => {
    if (!connected) { picker.current?.close(); actions.current?.close(); }
    else if (selectedCurrent?.deleted) actions.current?.close();
  }, [connected, selectedCurrent?.deleted]);

  useEffect(() => {
    const term = query.trim();
    if (!term) return;
    let cancelled = false;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setSearching(true); setSearchError(false);
      void chatRef.current.search(term, controller.signal).then(result => { if (!cancelled) setPeople(result.users); })
        .catch(() => { if (!cancelled) { setPeople([]); setSearchError(true); } })
        .finally(() => { if (!cancelled) setSearching(false); });
    }, 300);
    return () => { cancelled = true; clearTimeout(timer); controller.abort(); };
  }, [query, connected, offline, searchAttempt]);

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

  useEffect(() => {
    if (composer.current) { composer.current.style.height = 'auto'; composer.current.style.height = `${Math.min(composer.current.scrollHeight, 132)}px`; }
  }, [draft]);

  function send(sticker: StickerId | '' = '') {
    if (!chat.activeId || !connected || (!sticker && !draft.trim())) return;
    void chat.send({ clientId: crypto.randomUUID(), conversationId: chat.activeId, body: sticker ? '' : draft.trim(), sticker, createdAt: new Date().toISOString(), failed: false });
    if (!sticker) setDrafts(previous => ({ ...previous, [chat.activeId!]: '' }));
    setNearBottom(true); picker.current?.close();
  }
  function showActions(message: ChatMessage) {
    setSelected(message); setConfirmDelete(false); actions.current?.showModal();
  }
  async function act(action: 'pin' | 'delete') {
    if (!selected || working) return;
    setWorking(true);
    await chat.messageAction(action, selected.conversationId, selected.id);
    setWorking(false); actions.current?.close();
  }
  const errorKey = chat.error === 'rate_limited' ? 'chat.rateLimited' : chat.error === 'forbidden' ? 'chat.forbidden' : chat.error === 'not_found' ? 'chat.notFound' : 'chat.error';
  const openErrorKey = chat.openError === 'offline' ? 'chat.offline' : chat.openError === 'setup_required' ? 'chat.unconfigured' : chat.openError === 'unauthorized' ? 'chat.sessionExpired' : chat.openError === 'timeout' ? 'chat.openTimeout' : chat.openError === 'broker_unavailable' ? 'chat.serviceUnavailableHint' : chat.openError === 'not_found' ? 'chat.notFound' : chat.openError === 'rate_limited' ? 'chat.rateLimited' : 'chat.openError';

  return <div className={`chat-shell ${chat.activeId ? 'chat-thread-open' : ''}`}>
    <aside className="chat-inbox" aria-label={t('chat.conversations')}>
      <header className="chat-inbox-header">
        <h1 className="text-xl font-semibold tracking-tight">{t('Messenger')}</h1>
        <label className="chat-search"><Search size={16} strokeWidth={1.7} aria-hidden="true" /><input value={query} maxLength={41} onChange={event => { setQuery(event.target.value); setPeople([]); setSearching(!!event.target.value.trim()); setSearchError(false); }} placeholder={t('chat.searchPlaceholder')} aria-label={t('chat.search')} autoComplete="off" autoCapitalize="none" spellCheck={false} />{query && <button aria-label={t('chat.clearSearch')} onClick={() => setQuery('')}><X size={16} /></button>}</label>
      </header>
      {chat.openingPeerId && <div className="chat-open-notice" role="status"><LoaderCircle size={16} className="shrink-0 animate-spin" aria-hidden="true" /><p>{t('chat.opening')}</p></div>}
      {chat.openError && <div className="chat-open-notice is-error" role="alert"><div className="min-w-0 flex-1"><p>{t(openErrorKey)}</p>{chat.openError !== 'offline' && <button className="mt-2 text-accent-soft" onClick={chat.retryOpen}>{t('chat.retryLoad')}</button>}</div><button className="chat-icon-button" onClick={chat.clearOpenError} aria-label={t('chat.dismiss')}><X size={16} /></button></div>}
      <div className="chat-inbox-scroll scrollbar-thin">
        {query.trim() ? <>
          <p className="chat-section-label">{t('chat.searchResults')}</p>
          {searching ? <div className="chat-state" role="status"><LoaderCircle size={20} className="animate-spin" /><span>{t('chat.searching')}</span></div> : searchError ? <div className="chat-state" role="alert"><Search size={22} /><p>{t(offline ? 'chat.offline' : 'chat.searchError')}</p>{!offline && <button className="chat-load !my-1" onClick={() => { setSearching(true); setSearchAttempt(attempt => attempt + 1); }}>{t('chat.retryLoad')}</button>}</div> : people.length ? people.map(person => {
            return <button key={person.id} className="chat-person" disabled={!!chat.openingPeerId} aria-busy={chat.openingPeerId === person.id} onClick={() => { setNearBottom(true); void chat.open(person.id); }}><PersonAvatar person={person} /><span className="min-w-0 flex-1 text-left"><span className="block truncate text-sm font-medium">{person.name}</span><span className="mt-1 block truncate text-xs text-zinc-500">@{person.username}</span></span>{chat.openingPeerId === person.id ? <LoaderCircle size={16} className="shrink-0 animate-spin" aria-hidden="true" /> : <MessageCircle size={16} className="text-zinc-500" />}</button>;
          }) : <div className="chat-state"><Search size={22} /><p>{t('chat.noUsers')}</p></div>}
          <p className="px-5 pb-5 text-xs leading-5 text-zinc-600">{t('chat.publicSearch')}</p>
        </> : <>
          <p className="chat-section-label">{t('chat.conversations')}</p>
          <InboxNotice view={inboxState} retry={chat.retry} />
          {chat.conversations.map(row => <button key={row.id} className={`chat-person ${row.id === chat.activeId ? 'is-active' : ''}`} onClick={() => { setNearBottom(true); void chat.open(row.peer.id); }} disabled={!!chat.openingPeerId} aria-busy={chat.openingPeerId === row.peer.id}>
            <PersonAvatar person={row.peer} /><span className="min-w-0 flex-1 text-left"><span className="flex items-center justify-between gap-2"><span className="truncate text-sm font-medium">{row.peer.name}</span><span className="shrink-0 text-[10px] text-zinc-500">{row.lastMessage && formatDate(row.updatedAt, { hour: '2-digit', minute: '2-digit' })}</span></span><span className="mt-1 flex items-center gap-2"><span className={`min-w-0 flex-1 truncate text-xs ${row.unread ? 'text-zinc-200' : 'text-zinc-500'}`}>{preview(row.lastMessage)}</span>{row.unread && <span aria-label={t('chat.unread')} className="h-2 w-2 shrink-0 rounded-full bg-accent" />}</span></span>
          </button>)}
          {chat.inboxCursor && <button className="chat-load" onClick={() => void chat.moreInbox()} disabled={!connected}>{t('chat.moreConversations')}</button>}
        </>}
      </div>
      {!connected && chat.conversations.length > 0 && <div className="chat-connection" role="status"><span className="chat-status-dot" />{connectionLabel}{chat.status !== 'offline' && chat.status !== 'unconfigured' && <button className="ml-auto text-accent-soft" onClick={chat.retry}><span>{t('chat.retryLoad')}</span></button>}</div>}
    </aside>

    <section className="chat-thread" aria-label={t('chat.thread')}>
      {chat.activeId ? <>
        <header className="chat-thread-header"><button className="chat-icon-button md:hidden" onClick={chat.back} aria-label={t('chat.back')}><ArrowLeft size={21} /></button>{conversation && <PersonAvatar person={conversation.peer} />}{conversation ? <Link to={`${teacher ? '/teacher' : ''}/u/${conversation.peer.username}`} className="min-w-0 flex-1 py-1.5"><h2 className="truncate text-sm font-semibold">{conversation.peer.name}</h2><span className="mt-0.5 block text-xs text-zinc-500">@{conversation.peer.username}</span></Link> : <h2 className="min-w-0 flex-1 text-sm font-semibold">{t('chat.thread')}</h2>}{!connected && <span className="chat-thread-status" role="status" aria-label={connectionLabel}><WifiOff size={14} /><span>{connectionLabel}</span></span>}</header>
        {conversation?.pinnedMessage && <div className="chat-pinned"><Pin size={16} aria-hidden="true" /><div className="min-w-0 flex-1"><span className="block text-[11px] font-medium text-accent-soft">{t('chat.pinned')}</span><p className="mt-0.5 truncate text-xs text-zinc-300">{preview(conversation.pinnedMessage)}</p></div><button className="chat-icon-button" disabled={!connected} aria-label={t('chat.unpin')} onClick={() => void chat.messageAction('pin', chat.activeId!, null)}><X size={16} /></button></div>}
        {chat.error && <div className="chat-error" role="alert"><p>{t(errorKey)}</p><button aria-label={t('chat.dismiss')} onClick={chat.clearError}><X size={16} /></button></div>}
        <div className="chat-message-area">
          <div ref={list} className="chat-message-scroll scrollbar-thin" onScroll={event => { const el = event.currentTarget; setNearBottom(el.scrollHeight - el.scrollTop - el.clientHeight < 100); }}>
            {chat.hasMore[chat.activeId] && <button className="chat-load" disabled={chat.loading || chat.loadingMore || !connected} onClick={() => {
              const before = list.current; const height = before?.scrollHeight ?? 0;
              void chat.loadMore().then(() => requestAnimationFrame(() => { if (before) before.scrollTop += before.scrollHeight - height; }));
            }}>{chat.loadingMore ? <LoaderCircle className="animate-spin" size={16} /> : <ChevronDown className="rotate-180" size={16} />}{t('chat.older')}</button>}
            {chat.loading ? <div className="chat-state"><LoaderCircle size={22} className="animate-spin" /><span>{t('chat.loading')}</span></div> : connected && !chat.error && !rows.length && !pending.length && <div className="chat-thread-empty"><span className="chat-empty-icon"><MessageCircle size={27} strokeWidth={1.3} /></span><h3>{t('chat.sayHello')}</h3><p>{t('chat.firstMessage')}</p></div>}
            {rows.map((message, index) => {
              const mine = message.senderId === chat.userId;
              const previous = rows[index - 1];
              const newDay = !previous || new Date(previous.createdAt).toDateString() !== new Date(message.createdAt).toDateString();
              return <div key={message.id}>
                {newDay && <div className="chat-day"><span>{messageDay(message.createdAt)}</span></div>}
                <div className={`chat-message-row ${mine ? 'is-mine' : ''}`} data-message-id={message.id}>
                  <div className={`chat-bubble ${message.sticker && !message.deleted ? 'is-sticker' : ''} ${message.deleted ? 'is-deleted' : ''}`}>
                    {message.deleted ? <p className="text-xs italic text-zinc-500">{t('chat.deleted')}</p> : message.sticker ? <><Sticker id={message.sticker} /><span className="sr-only">{t(`chat.sticker.${message.sticker}`)}</span></> : <p className="chat-message-body">{message.body}</p>}
                    <div className="chat-message-meta">{conversation?.pinnedMessage?.id === message.id && <Pin size={11} aria-label={t('chat.pinned')} />}<time dateTime={message.createdAt}>{formatDate(message.createdAt, { hour: '2-digit', minute: '2-digit' })}</time>{mine && !message.deleted && (compareIds(conversation?.peerReadId ?? '0', message.id) >= 0 ? <CheckCheck size={14} className="text-accent-soft" aria-label={t('chat.read')} /> : <Check size={13} aria-label={t('chat.sent')} />)}</div>
                  </div>
                  {!message.deleted && <button className="chat-message-menu" aria-label={t('chat.actions')} onClick={() => showActions(message)}><MoreHorizontal size={17} /></button>}
                </div>
              </div>;
            })}
            {pending.map(message => <div className="chat-message-row is-mine" key={message.clientId}><div className={`chat-bubble ${message.sticker ? 'is-sticker' : ''}`}>
              {message.sticker ? <Sticker id={message.sticker} /> : <p className="chat-message-body">{message.body}</p>}
              <div className="chat-message-meta">{message.failed ? <button disabled={!connected} className="text-rose-300" onClick={() => void chat.send(message)}>{t('chat.retrySend')}</button> : <><LoaderCircle size={11} className="animate-spin" /><span>{t('chat.sending')}</span></>}</div>
            </div></div>)}
          </div>
          {!nearBottom && <button className="chat-jump" aria-label={t('chat.latest')} onClick={() => { setNearBottom(true); list.current?.scrollTo({ top: list.current.scrollHeight, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' }); }}><ArrowDown size={20} /></button>}
        </div>
        <form className="chat-composer" onSubmit={event => { event.preventDefault(); send(); }}>
          <button type="button" className="chat-icon-button" disabled={!connected} aria-label={t('chat.openPicker')} onClick={() => { caret.current = composer.current?.selectionStart ?? draft.length; selectionEnd.current = composer.current?.selectionEnd ?? caret.current; picker.current?.showModal(); }}><Smile size={23} strokeWidth={1.6} /></button>
          <textarea ref={composer} aria-label={t('chat.write')} placeholder={t(connected ? 'chat.write' : 'chat.offlineComposer')} value={draft} maxLength={4000} rows={1} disabled={!connected} onChange={event => setDrafts(previous => ({ ...previous, [chat.activeId!]: event.target.value }))} onKeyDown={event => {
            if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing && window.matchMedia('(pointer: fine)').matches) { event.preventDefault(); send(); }
          }} />
          <button className="chat-send" disabled={!connected || !draft.trim()} aria-label={t('chat.send')}><Send size={19} /></button>
        </form>
      </> : <div className="chat-welcome"><span className="chat-empty-icon"><MessageCircle size={32} strokeWidth={1.3} /></span><h2>{t('chat.welcome')}</h2><p>{t('chat.chooseConversation')}</p></div>}
    </section>

    <dialog ref={picker} className="chat-dialog chat-picker" aria-label={t('chat.openPicker')} onClick={event => { if (event.target === event.currentTarget) picker.current?.close(); }}>
      <div className="chat-dialog-surface"><header className="flex items-center gap-2 border-b border-white/[0.06] p-3"><button className={`chat-picker-tab ${pickerTab === 'emoji' ? 'is-active' : ''}`} onClick={() => setPickerTab('emoji')}><Smile size={17} />{t('chat.emojis')}</button><button className={`chat-picker-tab ${pickerTab === 'sticker' ? 'is-active' : ''}`} onClick={() => setPickerTab('sticker')}><StickerIcon size={17} />{t('chat.stickers')}</button><button className="chat-icon-button ml-auto" aria-label={t('chat.close')} onClick={() => picker.current?.close()}><X size={19} /></button></header>
        {pickerTab === 'emoji' ? <div className="chat-emoji-grid">{emojis.map(emoji => <button key={emoji} aria-label={emoji} onClick={() => {
          if (!chat.activeId) return;
          const at = Math.min(caret.current, draft.length);
          const end = Math.max(at, Math.min(selectionEnd.current, draft.length));
          const next = draft.slice(0, at) + emoji + draft.slice(end);
          if (next.length > 4000) return;
          setDrafts(previous => ({ ...previous, [chat.activeId!]: next })); caret.current = at + emoji.length; selectionEnd.current = caret.current;
        }}>{emoji}</button>)}</div> : <div className="p-3"><p className="mb-3 px-1 text-[11px] font-medium uppercase tracking-wider text-zinc-500">AnorDesk · {t('chat.stickerPack')}</p><div className="chat-sticker-grid">{stickerIds.map(id => <button key={id} disabled={!connected} aria-label={t(`chat.sticker.${id}`)} onClick={() => send(id)}><Sticker id={id} small /><span>{t(`chat.sticker.${id}`)}</span></button>)}</div></div>}
      </div>
    </dialog>
    <dialog ref={actions} onClose={() => setSelected(null)} className="chat-dialog chat-actions" aria-label={t('chat.actions')} onClick={event => { if (event.target === event.currentTarget) actions.current?.close(); }}>
      <div className="chat-dialog-surface p-3"><div className="flex items-center justify-between gap-3 px-2 pb-3"><h3 className="text-sm font-medium">{t(confirmDelete ? 'chat.deleteTitle' : 'chat.actions')}</h3><button className="chat-icon-button" onClick={() => actions.current?.close()} aria-label={t('chat.close')}><X size={18} /></button></div>
        {selectedCurrent && <p className="mx-2 mb-3 line-clamp-2 text-xs leading-5 text-zinc-500">{preview(selectedCurrent)}</p>}
        {confirmDelete ? <><p className="px-2 pb-4 text-sm leading-6 text-zinc-300">{t('chat.deleteExplanation')}</p><button className="chat-action-button text-rose-300" disabled={working || !connected} onClick={() => void act('delete')}><Trash2 size={18} />{t('chat.deleteEveryone')}</button><button className="chat-action-button" onClick={() => setConfirmDelete(false)}>{t('chat.cancel')}</button></> : <>
          <button className="chat-action-button" disabled={!connected} onClick={() => void act('pin')}><Pin size={18} />{t('chat.pin')}</button>
          {selected?.senderId === chat.userId && <button className="chat-action-button text-rose-300" onClick={() => setConfirmDelete(true)} disabled={!connected}><Trash2 size={18} />{t('chat.deleteEveryone')}</button>}
        </>}
      </div>
    </dialog>
  </div>;
}
