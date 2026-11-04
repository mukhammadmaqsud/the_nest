import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuthStore } from '@/store/useAuthStore';
import { MessengerClient, ChatFailure } from './client';
import { queueMessage, readOutbox, readSnapshot, removeQueued, saveSnapshot, type QueuedMessage } from './deviceCache';
import { compareIds, mergeConversation, mergeMessages, replaceHistory, replaceInbox, type ChatMessage, type ChatPerson, type ConnectionStatus, type Conversation, type HistoryPage, type InboxPage, type InboxStatus, type StickerId } from './protocol';

export type PendingMessage = QueuedMessage;
export interface ChatNotification { id: string; conversationId: string; peer: ChatPerson; body: string; sticker: StickerId | ''; contactRequest?: boolean }

export function useMessengerController() {
  const userId = useAuthStore(state => state.user?.id ?? '');
  const [status, setStatus] = useState<ConnectionStatus>('connecting');
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [messages, setMessages] = useState<Record<string, ChatMessage[]>>({});
  const [pending, setPending] = useState<PendingMessage[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [inboxCursor, setInboxCursor] = useState<InboxPage['next']>(null);
  const [inboxStatus, setInboxStatus] = useState<InboxStatus>('loading');
  const [error, setError] = useState<string | null>(null);
  const [openingPeerId, setOpeningPeerId] = useState<string | null>(null);
  const [openError, setOpenError] = useState<string | null>(null);
  const [hasUnread, setHasUnread] = useState(false);
  const [notification, setNotification] = useState<ChatNotification | null>(null);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const client = useRef<MessengerClient | null>(null);
  const liveStatus = useRef<ConnectionStatus>('connecting');
  const active = useRef<string | null>(null);
  const latestRead = useRef<Record<string, string>>({});
  const historyCursors = useRef<Record<string, string>>({});
  const mounted = useRef(false);
  const hydrated = useRef(false);
  const pendingRows = useRef<PendingMessage[]>([]);
  const [httpReady, setHttpReady] = useState(false);
  const updatePending = useCallback((update: (rows: PendingMessage[]) => PendingMessage[]) => {
    pendingRows.current = update(pendingRows.current); setPending(pendingRows.current);
  }, []);
  const inboxRequest = useRef(0);
  const opening = useRef<string | null>(null);
  const openRequest = useRef(0);
  const lastOpenedPeer = useRef<string | null>(null);
  const viewing = useRef(false);
  const conversationRows = useRef<Conversation[]>([]);
  const messageRows = useRef<Record<string, ChatMessage[]>>({});
  const historyRequests = useRef<Record<string, number>>({});
  const seenNotifications = useRef(new Set<string>());
  const forgetConversation = useCallback((id: string) => {
    // An explicit server denial is different from an outage. Do not keep a
    // device copy of a thread that no longer exists or is no longer accessible.
    conversationRows.current = conversationRows.current.filter(row => row.id !== id);
    messageRows.current = { ...messageRows.current, [id]: [] };
    setConversations(conversationRows.current);
    setMessages(rows => ({ ...rows, [id]: [] }));
    void saveSnapshot(userId, { conversations: conversationRows.current, messages: messageRows.current });
  }, [userId]);
  const fail = useCallback((failure: unknown) => {
    if (mounted.current) setError(failure instanceof ChatFailure ? failure.code : 'unavailable');
  }, []);
  const upsert = useCallback((conversation: Conversation, unread?: boolean) => {
    const previous = conversationRows.current.find(row => row.id === conversation.id);
    if (previous && previous.version > conversation.version) return;
    const next = mergeConversation(conversationRows.current, conversation);
    conversationRows.current = next; setConversations(next);
    if (conversation.clearedThrough && conversation.clearedThrough !== '0') {
      setMessages(rows => {
        const next = { ...rows, [conversation.id]: (rows[conversation.id] ?? []).filter(message => compareIds(message.id, conversation.clearedThrough!) > 0) };
        messageRows.current = next; return next;
      });
    }
    setHasUnread(current => (unread ?? current) || next.some(row => row.unread));
  }, []);
  const accept = useCallback((incoming: ChatMessage[]) => {
    if (!incoming.length) return;
    setMessages(rows => {
      const next = { ...rows };
      for (const row of incoming) {
        if (compareIds(row.id, conversationRows.current.find(conversation => conversation.id === row.conversationId)?.clearedThrough ?? '0') <= 0) continue;
        next[row.conversationId] = mergeMessages(next[row.conversationId] ?? [], [row], historyCursors.current[row.conversationId]);
      }
      messageRows.current = next; return next;
    });
    const received = new Set(incoming.filter(row => row.senderId === userId).map(row => row.clientId));
    updatePending(rows => rows.filter(row => !received.has(row.clientId)));
    for (const id of received) void removeQueued(userId, id).catch(() => {});
  }, [userId, updatePending]);
  const replacePage = useCallback((conversationId: string, page: ChatMessage[], previous: Map<string, number>) => {
    setMessages(rows => {
      const cleared = conversationRows.current.find(row => row.id === conversationId)?.clearedThrough ?? '0';
      const next = { ...rows, [conversationId]: replaceHistory(rows[conversationId] ?? [], page.filter(row => compareIds(row.id, cleared) > 0), previous) };
      messageRows.current = next; return next;
    });
  }, []);
  const read = useCallback((conversationId: string, messageId: string) => {
    if (!viewing.current || document.visibilityState !== 'visible' || compareIds(latestRead.current[conversationId] ?? '0', messageId) >= 0) return;
    latestRead.current[conversationId] = messageId;
    void client.current?.command('read', { conversationId, messageId }).catch(() => { delete latestRead.current[conversationId]; });
  }, []);
  const loadHistory = useCallback(async (conversationId: string, before?: string) => {
    const current = client.current;
    if (!current) return;
    const generation = before ? historyRequests.current[conversationId] ?? 0 : (historyRequests.current[conversationId] ?? 0) + 1;
    historyRequests.current[conversationId] = generation;
    const previous = new Map((messageRows.current[conversationId] ?? []).map(row => [row.id, row.revision ?? 0]));
    let result: HistoryPage;
    try { result = await current.read<HistoryPage>('history', { conversationId, ...(before ? { before } : {}) }); }
    catch (error) {
      if (!mounted.current || current !== client.current || historyRequests.current[conversationId] !== generation) return;
      if (error instanceof ChatFailure && error.code === 'not_found') forgetConversation(conversationId);
      throw error;
    }
    if (!mounted.current || current !== client.current || historyRequests.current[conversationId] !== generation) return;
    if (result.messages[0]) historyCursors.current[conversationId] = result.messages[0].id;
    setHttpReady(true);
    upsert(result.conversation);
    if (!before) replacePage(conversationId, result.messages, previous);
    accept(result.messages);
    setHasMore(rows => ({ ...rows, [conversationId]: result.hasMore }));
    if (active.current === conversationId) setError(null);
    if (!before && active.current === conversationId) {
      const last = result.messages.at(-1);
      if (last) read(conversationId, last.id);
    }
  }, [accept, read, replacePage, upsert, forgetConversation]);

  const loadInbox = useCallback(async (socket: MessengerClient) => {
    const request = ++inboxRequest.current;
    const previous = new Map(conversationRows.current.map(row => [row.id, row.version]));
    if (!conversationRows.current.length) setInboxStatus('loading');
    try {
      const page = await socket.read<InboxPage>('inbox');
      if (!mounted.current || client.current !== socket || inboxRequest.current !== request) return;
      const next = replaceInbox(conversationRows.current, page.conversations, previous);
      conversationRows.current = next; setConversations(next);
      setHasUnread(!!page.hasUnread || next.some(row => row.unread));
      setInboxCursor(page.next); setInboxStatus('ready'); setHttpReady(true);
      return true;
    } catch {
      if (mounted.current && client.current === socket && inboxRequest.current === request) setInboxStatus('error');
      return false;
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    const socket = new MessengerClient(userId, value => { liveStatus.current = value; setStatus(value); }, () => {
      setError(null); latestRead.current = {}; historyCursors.current = {};
      // Reload after reconnect: discarded old pages cannot retain missed deletes.
      setHasMore({});
      void loadInbox(socket);
      if (active.current && viewing.current) {
        setLoading(true);
        void loadHistory(active.current).catch(fail).finally(() => { if (mounted.current) setLoading(false); });
      }
    }, event => {
      upsert(event.conversation, event.hasUnread);
      if (event.message) accept([event.message]);
      const message = event.message;
      if (event.kind === 'requested' && event.conversation.requestStatus === 'incoming') {
        const id = `request:${event.conversation.id}:${event.conversation.version}`;
        if (!seenNotifications.current.has(id)) {
          seenNotifications.current.add(id);
          if (seenNotifications.current.size > 1000) seenNotifications.current.delete(seenNotifications.current.values().next().value!);
          setNotification({ id, conversationId: event.conversation.id, peer: event.conversation.peer, body: '', sticker: '', contactRequest: true });
        }
      }
      if (message && event.kind === 'sent' && message.senderId !== userId && !message.deleted && !seenNotifications.current.has(message.id)) {
        seenNotifications.current.add(message.id);
        if (seenNotifications.current.size > 1000) seenNotifications.current.delete(seenNotifications.current.values().next().value!);
        if (!(viewing.current && active.current === event.conversation.id && document.visibilityState === 'visible')) {
          setNotification({ id: message.id, conversationId: event.conversation.id, peer: event.conversation.peer, body: message.body, sticker: message.sticker });
        }
      }
      if (!event.conversation.unread) setNotification(previous => previous?.conversationId === event.conversation.id ? null : previous);
      else if (message?.deleted) setNotification(previous => previous?.id === message.id ? null : previous);
      // Merely receiving a message is not a read receipt; the visible thread marks it.
    });
    client.current = socket;
    void (async () => {
      const saved = await readSnapshot(userId);
      if (!mounted.current || client.current !== socket) return;
      if (saved && !conversationRows.current.length) {
        conversationRows.current = saved.conversations; messageRows.current = saved.messages;
        setConversations(saved.conversations); setMessages(saved.messages);
      }
      hydrated.current = true;
      if (navigator.onLine) void loadInbox(socket);
    })();
    socket.start();
    let lastRecovery = Date.now();
    let refreshing = false;
    let lastSync = 0;
    let delay = 10_000;
    let refreshTimer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      if (mounted.current && client.current === socket && navigator.onLine && viewing.current && document.visibilityState !== 'hidden' && !refreshing &&
          (liveStatus.current !== 'connected' || Date.now() - lastSync >= 60_000)) {
        refreshing = true;
        try {
          const id = active.current;
          const previousVersion = conversationRows.current.find(row => row.id === id)?.version;
          const loaded = await loadInbox(socket);
          const currentVersion = conversationRows.current.find(row => row.id === id)?.version;
          if (id && (previousVersion !== currentVersion || currentVersion === undefined || !messageRows.current[id]?.length)) await loadHistory(id);
          if (loaded) lastSync = Date.now();
          delay = loaded ? 10_000 : Math.min(60_000, delay * 2);
        } catch { delay = Math.min(60_000, delay * 2); }
        finally { refreshing = false; }
      }
      if (mounted.current && client.current === socket) refreshTimer = setTimeout(() => void poll(), delay + Math.random() * 1000);
    };
    // Visible Messenger only. Periodic reconciliation also covers a dropped
    // live broadcast after a successful database commit; no hidden-tab polling.
    refreshTimer = setTimeout(() => void poll(), delay);
    const wake = () => {
      socket.wake();
      if (document.visibilityState === 'hidden' || !navigator.onLine || Date.now() - lastRecovery < 15_000) return;
      lastRecovery = Date.now();
      void loadInbox(socket);
      if (active.current && viewing.current) void loadHistory(active.current).catch(fail);
    };
    window.addEventListener('online', wake);
    window.addEventListener('offline', socket.offline);
    window.addEventListener('focus', wake);
    document.addEventListener('visibilitychange', wake);
    return () => {
      mounted.current = false; hydrated.current = false; clearTimeout(refreshTimer); socket.stop(); client.current = null;
      window.removeEventListener('online', wake);
      window.removeEventListener('offline', socket.offline);
      window.removeEventListener('focus', wake);
      document.removeEventListener('visibilitychange', wake);
    };
  }, [userId, accept, fail, loadHistory, loadInbox, upsert]);

  useEffect(() => {
    if (!hydrated.current) return;
    const timer = setTimeout(() => { void saveSnapshot(userId, { conversations, messages }); }, 300);
    return () => clearTimeout(timer);
  }, [userId, conversations, messages]);

  useEffect(() => {
    let stopped = false, flushing = false;
    let timer: ReturnType<typeof setTimeout>;
    let delay = 1000;
    const current = () => !stopped && useAuthStore.getState().user?.id === userId;
    const flush = async () => {
      if (!current() || flushing || !navigator.onLine || !useAuthStore.getState().accessToken || document.visibilityState === 'hidden') return;
      flushing = true;
      try {
        const stored = await readOutbox(userId).catch(() => pendingRows.current);
        if (!current()) return;
        updatePending(rows => [...stored.filter(row => !rows.some(item => item.clientId === row.clientId)), ...rows]);
        for (const item of pendingRows.current) {
          if (!current() || !navigator.onLine) break;
          if (item.failed) continue;
          try {
            const socket = client.current;
            if (!socket) break;
            const result = await socket.command<{ message: ChatMessage; conversation: Conversation }>('send', item as unknown as Record<string, unknown>);
            if (!current()) return;
            setHttpReady(true); upsert(result.conversation); accept([result.message]); setError(null);
            await removeQueued(userId, item.clientId).catch(() => {});
            delay = 1000;
          } catch (error) {
            if (!current()) return;
            const code = error instanceof ChatFailure ? error.code : 'unavailable';
            if (['offline', 'unavailable', 'timeout', 'rate_limited'].includes(code)) {
              delay = code === 'rate_limited' ? 60_000 : Math.min(60_000, delay * 2);
              clearTimeout(timer); timer = setTimeout(() => void flush(), delay);
              break;
            }
            // Privacy, block and deleted-thread errors need user attention,
            // rather than an infinite background retry.
            const failed = { ...item, failed: true };
            await queueMessage(userId, failed).catch(() => {});
            if (!current()) return;
            updatePending(rows => rows.map(row => row.clientId === item.clientId ? failed : row));
            setError(code);
          }
        }
      } finally {
        flushing = false;
        if (current() && navigator.onLine && pendingRows.current.some(row => !row.failed)) {
          clearTimeout(timer); timer = setTimeout(() => void flush(), delay);
        }
      }
    };
    const wake = () => { clearTimeout(timer); void flush(); };
    const unsubscribe = useAuthStore.subscribe((state, previous) => { if (state.accessToken && state.accessToken !== previous.accessToken) wake(); });
    void readOutbox(userId).then(rows => { if (current()) { updatePending(previous => [...rows.filter(row => !previous.some(item => item.clientId === row.clientId)), ...previous]); void flush(); } }).catch(() => {});
    window.addEventListener('online', wake); window.addEventListener('anordesk-chat-outbox', wake);
    window.addEventListener('focus', wake); document.addEventListener('visibilitychange', wake);
    return () => { stopped = true; clearTimeout(timer); unsubscribe(); window.removeEventListener('online', wake); window.removeEventListener('anordesk-chat-outbox', wake); window.removeEventListener('focus', wake); document.removeEventListener('visibilitychange', wake); };
  }, [userId, accept, upsert, updatePending]);

  const select = async (id: string) => {
    active.current = id; setActiveId(id); setLoading(!(messageRows.current[id]?.length)); setError(null);
    delete historyCursors.current[id];
    setHasMore(rows => ({ ...rows, [id]: false }));
    try { if (navigator.onLine) await loadHistory(id); } catch (failure) { fail(failure); }
    finally { if (mounted.current && active.current === id) setLoading(false); }
  };
  const open = async (peerId: string) => {
    if (opening.current === peerId) return;
    const socket = client.current;
    if (!socket) return;
    const known = conversationRows.current.find(row => row.peer.id === peerId);
    if (active.current === known?.id) {
      if (opening.current) { openRequest.current++; opening.current = null; setOpeningPeerId(null); setLoading(false); }
      return;
    }
    const request = ++openRequest.current;
    const previous = new Map((messageRows.current[known?.id ?? ''] ?? []).map(row => [row.id, row.revision ?? 0]));
    const generation = known ? (historyRequests.current[known.id] ?? 0) + 1 : 0;
    if (known) historyRequests.current[known.id] = generation;
    opening.current = peerId; lastOpenedPeer.current = peerId;
    setOpeningPeerId(peerId); setOpenError(null); setError(null);
    if (known) { active.current = known.id; setActiveId(known.id); setLoading(!messages[known.id]); }
    if (known && !navigator.onLine) { setLoading(false); opening.current = null; setOpeningPeerId(null); return; }
    try {
      const page = await socket.open(peerId, known?.id);
      if (!mounted.current || client.current !== socket || openRequest.current !== request || known && historyRequests.current[known.id] !== generation) return;
      setHttpReady(true);
      active.current = page.conversation.id; setActiveId(page.conversation.id);
      setLoading(false);
      if (page.messages[0]) historyCursors.current[page.conversation.id] = page.messages[0].id;
      upsert(page.conversation); replacePage(page.conversation.id, page.messages, previous); accept(page.messages); setHasMore(rows => ({ ...rows, [page.conversation.id]: page.hasMore }));
    } catch (failure) {
      if (mounted.current && client.current === socket && openRequest.current === request && known && failure instanceof ChatFailure && failure.code === 'not_found') forgetConversation(known.id);
      if (mounted.current && client.current === socket && openRequest.current === request && known && active.current === known.id) fail(failure);
      if (mounted.current && client.current === socket && openRequest.current === request) { setLoading(false); setOpenError(failure instanceof ChatFailure ? failure.code : 'unavailable'); }
    } finally {
      if (mounted.current && client.current === socket && openRequest.current === request) { opening.current = null; setOpeningPeerId(null); }
    }
  };
  const send = async (item: PendingMessage) => {
    if (useAuthStore.getState().user?.id !== userId) return false;
    setError(null);
    try {
      if (!await queueMessage(userId, { ...item, failed: false })) { setError('outbox_full'); return false; }
    } catch {
      // Keep the draft intact: never pretend an offline message is safely saved.
      if (!navigator.onLine) { setError('storage_unavailable'); return false; }
      try {
        const result = await client.current!.command<{ message: ChatMessage; conversation: Conversation }>('send', item as unknown as Record<string, unknown>);
        if (useAuthStore.getState().user?.id !== userId) return false;
        setHttpReady(true); upsert(result.conversation); accept([result.message]); return true;
      } catch (error) { fail(error); return false; }
    }
    if (!mounted.current || useAuthStore.getState().user?.id !== userId) return false;
    updatePending(rows => [...rows.filter(row => row.clientId !== item.clientId), { ...item, failed: false }]);
    window.dispatchEvent(new Event('anordesk-chat-outbox'));
    return true;
  };
  const messageAction = async (action: 'delete' | 'pin', conversationId: string, messageId: string | null, forEveryone = false) => {
    setError(null);
    try {
      if (!client.current) throw new ChatFailure('offline');
      const result = await client.current.command<{ message?: ChatMessage; conversation?: Conversation }>(action === 'delete' ? 'deleteMessage' : action, { conversationId, messageId, ...(action === 'delete' ? { forEveryone } : {}) });
      if (!mounted.current) return;
      if (result.conversation) upsert(result.conversation);
      if (action === 'delete' && result.message) accept([result.message]);
      return true;
    } catch (failure) { fail(failure); return false; }
  };
  const deleteConversation = async (conversationId: string, forEveryone: boolean, clearOnly = false) => {
    try {
      if (!client.current) throw new ChatFailure('offline');
      const result = await client.current.command<{ conversation: Conversation }>(clearOnly ? 'clearHistory' : 'deleteConversation', { conversationId, forEveryone });
      if (!mounted.current) return false;
      upsert(result.conversation);
      const cancelled = pendingRows.current.filter(row => row.conversationId === conversationId);
      for (const item of cancelled) await removeQueued(userId, item.clientId).catch(() => {});
      updatePending(rows => rows.filter(row => row.conversationId !== conversationId));
      if (!clearOnly && active.current === conversationId) {
        openRequest.current++; opening.current = null; setOpeningPeerId(null);
        active.current = null; setActiveId(null); setLoading(false);
      }
      return true;
    } catch (failure) { fail(failure); return false; }
  };
  const conversationAction = async (action: 'chatPreferences' | 'contactRequest' | 'contactRespond', conversationId: string, data: Record<string, unknown> = {}) => {
    setError(null);
    try {
      if (!client.current) throw new ChatFailure('offline');
      const result = await client.current.command<{ conversation: Conversation }>(action, { conversationId, ...data });
      if (!mounted.current) return false;
      upsert(result.conversation); return true;
    } catch (failure) { fail(failure); return false; }
  };
  const edit = async (message: ChatMessage, body: string) => {
    try {
      if (!client.current) throw new ChatFailure('offline');
      const result = await client.current.command<{ message: ChatMessage; conversation: Conversation }>('edit', { conversationId: message.conversationId, messageId: message.id, body, revision: message.revision ?? 0 });
      if (!mounted.current) return false;
      upsert(result.conversation); accept([result.message]); setError(null); return true;
    } catch (failure) { fail(failure); return false; }
  };
  const setViewing = useCallback((value: boolean) => {
    viewing.current = value;
    if (value && active.current) void loadHistory(active.current).catch(() => {});
  }, [loadHistory]);
  const dismissNotification = useCallback(() => setNotification(null), []);
  return {
    supportsSticker: (id: string) => client.current?.supportsSticker(id) ?? true,
    userId, status, httpReady, conversations, messages, activeId, hasMore, loading, loadingMore, error, pending, inboxCursor, inboxStatus, openingPeerId, openError, drafts, setDrafts,
    clearOpenError: () => setOpenError(null), retryOpen: () => { if (lastOpenedPeer.current) void open(lastOpenedPeer.current); },
    hasUnread, notification, dismissNotification, setViewing, edit, deleteConversation, conversationAction,
    select, open, send, messageAction, read, clearError: () => setError(null), retry: () => {
      const socket = client.current;
      if (!socket) return;
      void loadInbox(socket);
      if (active.current) void loadHistory(active.current).catch(fail);
      if (status !== 'connected') socket.wake();
    },
    back: () => { openRequest.current++; opening.current = null; setOpeningPeerId(null); active.current = null; setActiveId(null); setLoading(false); },
    search: (query: string, signal?: AbortSignal) => client.current?.search(query, signal) ?? Promise.reject(new ChatFailure('offline')),
    loadMore: async () => {
      const id = active.current;
      if (!id || loadingMore) return;
      setLoadingMore(true);
      try { await loadHistory(id, historyCursors.current[id]); } catch (failure) { fail(failure); }
      finally { if (mounted.current) setLoadingMore(false); }
    },
    moreInbox: async () => {
      if (!inboxCursor || !client.current) return;
      try {
        const socket = client.current;
        const page = await socket.read<InboxPage>('inbox', { before: inboxCursor });
        if (!mounted.current || client.current !== socket) return;
        const next = page.conversations.reduce(mergeConversation, conversationRows.current);
        conversationRows.current = next; setConversations(next); setHasUnread(!!page.hasUnread || next.some(row => row.unread)); setInboxCursor(page.next);
      } catch (failure) { fail(failure); }
    },
  };
}
