import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuthStore } from '@/store/useAuthStore';
import { MessengerClient, ChatFailure } from './client';
import { compareIds, mergeConversation, mergeMessages, type ChatMessage, type ChatPerson, type ConnectionStatus, type Conversation, type FocusStickerData, type HistoryPage, type InboxPage, type InboxStatus, type StickerId } from './protocol';

export interface PendingMessage { clientId: string; conversationId: string; body: string; sticker: StickerId | ''; createdAt: string; failed: boolean; day?: string; stickerData?: FocusStickerData }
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
  const active = useRef<string | null>(null);
  const latestRead = useRef<Record<string, string>>({});
  const historyCursors = useRef<Record<string, string>>({});
  const mounted = useRef(false);
  const inboxRequest = useRef(0);
  const opening = useRef<string | null>(null);
  const openRequest = useRef(0);
  const lastOpenedPeer = useRef<string | null>(null);
  const viewing = useRef(false);
  const conversationRows = useRef<Conversation[]>([]);
  const seenNotifications = useRef(new Set<string>());
  const fail = useCallback((failure: unknown) => {
    if (mounted.current) setError(failure instanceof ChatFailure ? failure.code : 'unavailable');
  }, []);
  const upsert = useCallback((conversation: Conversation, unread?: boolean) => {
    const previous = conversationRows.current.find(row => row.id === conversation.id);
    if (previous && previous.version > conversation.version) return;
    const next = mergeConversation(conversationRows.current, conversation);
    conversationRows.current = next; setConversations(next);
    if (conversation.clearedThrough && conversation.clearedThrough !== '0') {
      setMessages(rows => ({ ...rows, [conversation.id]: (rows[conversation.id] ?? []).filter(message => compareIds(message.id, conversation.clearedThrough!) > 0) }));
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
      return next;
    });
    const received = new Set(incoming.map(row => row.clientId));
    setPending(rows => rows.filter(row => !received.has(row.clientId)));
  }, []);
  const read = useCallback((conversationId: string, messageId: string) => {
    if (!viewing.current || document.visibilityState !== 'visible' || compareIds(latestRead.current[conversationId] ?? '0', messageId) >= 0) return;
    latestRead.current[conversationId] = messageId;
    void client.current?.request('read', { conversationId, messageId }).catch(() => { delete latestRead.current[conversationId]; });
  }, []);
  const loadHistory = useCallback(async (conversationId: string, before?: string) => {
    const current = client.current;
    if (!current) return;
    const result = await current.request<HistoryPage>('history', { conversationId, ...(before ? { before } : {}) });
    if (!mounted.current || current !== client.current) return;
    if (result.messages[0]) historyCursors.current[conversationId] = result.messages[0].id;
    upsert(result.conversation); accept(result.messages);
    setHasMore(rows => ({ ...rows, [conversationId]: result.hasMore }));
    if (!before && active.current === conversationId) {
      const last = result.messages.at(-1);
      if (last) read(conversationId, last.id);
    }
  }, [accept, read, upsert]);

  const loadInbox = useCallback(async (socket: MessengerClient) => {
    const request = ++inboxRequest.current;
    setInboxStatus('loading');
    try {
      const page = await socket.request<InboxPage>('inbox');
      if (!mounted.current || client.current !== socket || inboxRequest.current !== request) return;
      const next = page.conversations.reduce(mergeConversation, conversationRows.current);
      conversationRows.current = next; setConversations(next);
      setHasUnread(!!page.hasUnread || next.some(row => row.unread));
      setInboxCursor(page.next); setInboxStatus('ready');
    } catch {
      if (mounted.current && client.current === socket && inboxRequest.current === request) setInboxStatus('error');
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    const socket = new MessengerClient(userId, setStatus, () => {
      setError(null); latestRead.current = {}; historyCursors.current = {};
      // Reload after reconnect: discarded old pages cannot retain missed deletes.
      setMessages({}); conversationRows.current = []; setConversations([]); setHasMore({});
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
    socket.start();
    window.addEventListener('online', socket.wake);
    window.addEventListener('offline', socket.offline);
    window.addEventListener('focus', socket.wake);
    document.addEventListener('visibilitychange', socket.wake);
    return () => {
      mounted.current = false; socket.stop(); client.current = null;
      window.removeEventListener('online', socket.wake);
      window.removeEventListener('offline', socket.offline);
      window.removeEventListener('focus', socket.wake);
      document.removeEventListener('visibilitychange', socket.wake);
    };
  }, [userId, accept, fail, loadHistory, loadInbox, upsert]);

  const select = async (id: string) => {
    active.current = id; setActiveId(id); setLoading(true); setError(null);
    delete historyCursors.current[id];
    setHasMore(rows => ({ ...rows, [id]: false }));
    setMessages(rows => ({ ...rows, [id]: [] }));
    try { await loadHistory(id); } catch (failure) { fail(failure); }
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
    opening.current = peerId; lastOpenedPeer.current = peerId;
    setOpeningPeerId(peerId); setOpenError(null); setError(null);
    if (known) { active.current = known.id; setActiveId(known.id); setLoading(!messages[known.id]); }
    try {
      const page = await socket.open(peerId, known?.id);
      if (!mounted.current || client.current !== socket || openRequest.current !== request) return;
      active.current = page.conversation.id; setActiveId(page.conversation.id);
      setLoading(false);
      if (page.messages[0]) historyCursors.current[page.conversation.id] = page.messages[0].id;
      upsert(page.conversation); accept(page.messages); setHasMore(rows => ({ ...rows, [page.conversation.id]: page.hasMore }));
    } catch (failure) {
      if (mounted.current && client.current === socket && openRequest.current === request) { setLoading(false); setOpenError(failure instanceof ChatFailure ? failure.code : 'unavailable'); }
    } finally {
      if (mounted.current && client.current === socket && openRequest.current === request) { opening.current = null; setOpeningPeerId(null); }
    }
  };
  const send = async (item: PendingMessage) => {
    setError(null);
    setPending(rows => [...rows.filter(row => row.clientId !== item.clientId), { ...item, failed: false }]);
    try {
      if (!client.current) throw new ChatFailure('offline');
      const result = await client.current.request<{ message: ChatMessage; conversation: Conversation }>('send', item as unknown as Record<string, unknown>);
      if (!mounted.current) return;
      upsert(result.conversation); accept([result.message]);
    } catch (failure) {
      if (!mounted.current) return;
      setPending(rows => rows.map(row => row.clientId === item.clientId ? { ...row, failed: true } : row));
      fail(failure);
    }
  };
  const messageAction = async (action: 'delete' | 'pin', conversationId: string, messageId: string | null, forEveryone = false) => {
    setError(null);
    try {
      if (!client.current) throw new ChatFailure('offline');
      const result = await client.current.request<{ message?: ChatMessage; conversation?: Conversation }>(action === 'delete' ? 'deleteMessage' : action, { conversationId, messageId, ...(action === 'delete' ? { forEveryone } : {}) });
      if (!mounted.current) return;
      if (result.conversation) upsert(result.conversation);
      if (action === 'delete' && result.message) accept([result.message]);
      return true;
    } catch (failure) { fail(failure); return false; }
  };
  const deleteConversation = async (conversationId: string, forEveryone: boolean, clearOnly = false) => {
    try {
      if (!client.current) throw new ChatFailure('offline');
      const result = await client.current.request<{ conversation: Conversation }>(clearOnly ? 'clearHistory' : 'deleteConversation', { conversationId, forEveryone });
      if (!mounted.current) return false;
      upsert(result.conversation);
      setPending(rows => rows.filter(row => row.conversationId !== conversationId));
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
      const result = await client.current.request<{ conversation: Conversation }>(action, { conversationId, ...data });
      if (!mounted.current) return false;
      upsert(result.conversation); return true;
    } catch (failure) { fail(failure); return false; }
  };
  const edit = async (message: ChatMessage, body: string) => {
    try {
      if (!client.current) throw new ChatFailure('offline');
      const result = await client.current.request<{ message: ChatMessage; conversation: Conversation }>('edit', { conversationId: message.conversationId, messageId: message.id, body, revision: message.revision ?? 0 });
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
    userId, status, conversations, messages, activeId, hasMore, loading, loadingMore, error, pending, inboxCursor, inboxStatus, openingPeerId, openError, drafts, setDrafts,
    clearOpenError: () => setOpenError(null), retryOpen: () => { if (lastOpenedPeer.current) void open(lastOpenedPeer.current); },
    hasUnread, notification, dismissNotification, setViewing, edit, deleteConversation, conversationAction,
    select, open, send, messageAction, read, clearError: () => setError(null), retry: () => {
      const socket = client.current;
      if (!socket) return;
      if (status === 'connected') {
        void loadInbox(socket);
        if (active.current) void loadHistory(active.current).catch(fail);
      } else socket.wake();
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
        const page = await client.current.request<InboxPage>('inbox', { before: inboxCursor });
        if (!mounted.current) return;
        const next = page.conversations.reduce(mergeConversation, conversationRows.current);
        conversationRows.current = next; setConversations(next); setHasUnread(!!page.hasUnread || next.some(row => row.unread)); setInboxCursor(page.next);
      } catch (failure) { fail(failure); }
    },
  };
}
