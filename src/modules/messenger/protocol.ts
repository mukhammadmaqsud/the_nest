export interface ChatPerson { id: string; name: string; username: string; role: 'STUDENT' | 'TEACHER' | null; isPublic?: boolean; avatar?: string | null }
export const personName = (person: ChatPerson) => person.name || `@${person.username}`;
export const conversationName = (conversation: Conversation) => conversation.alias || personName(conversation.peer);
// Atlas positions and message IDs stay stable when a pose is retired from the picker.
export const everydayStickerCells = { hello: 0, goodbye: 1, thanks: 2, okay: 3, laugh: 4, surprised: 5, sad: 6, sorry: 7, love: 8 } as const;
export type EverydayStickerId = keyof typeof everydayStickerCells;
export const conversationStickerCells = { studying: 0, eating: 1, calling: 2, sleeping: 3, celebrate: 4 } as const;
export type ConversationStickerId = keyof typeof conversationStickerCells;
export const stickerIds = ['hello', 'okay', 'laugh', 'surprised', 'studying', 'eating', 'calling', 'sleeping', 'celebrate'] as const;
export type StickerId = EverydayStickerId | ConversationStickerId | 'anor-wave' | 'study-star' | 'coffee-break' | 'well-done' | 'lock-in' | 'brain-loading' | 'deadline' | 'big-win' | 'focus-score' | 'busy' | 'gone' | 'stone' | 'later';
export const allStickerIds: readonly StickerId[] = [...Object.keys(everydayStickerCells) as EverydayStickerId[], ...Object.keys(conversationStickerCells) as ConversationStickerId[], 'anor-wave', 'study-star', 'coffee-break', 'well-done', 'lock-in', 'brain-loading', 'deadline', 'big-win', 'focus-score', 'busy', 'gone', 'stone', 'later'];
export function everydaySticker(id: string): id is EverydayStickerId { return Object.hasOwn(everydayStickerCells, id); }
export function conversationSticker(id: string): id is ConversationStickerId { return Object.hasOwn(conversationStickerCells, id); }
export interface FocusStickerData { day: string; focusSeconds: number; sessions: number }
export interface ChatMessage {
  id: string; conversationId: string; senderId: string; clientId: string;
  body: string; sticker: StickerId | ''; createdAt: string; deleted: boolean;
  revision?: number; editedAt?: string | null; stickerData?: FocusStickerData | Record<string, never>; hidden?: boolean;
}
export interface Conversation {
  id: string; peer: ChatPerson; updatedAt: string; version: number;
  lastMessage: ChatMessage | null; pinnedMessage: ChatMessage | null;
  readId: string; peerReadId: string; unread: boolean; listed?: boolean; clearedThrough?: string;
  alias?: string; pinned?: boolean; canSend?: boolean; requestStatus?: 'none' | 'incoming' | 'outgoing' | 'accepted' | 'declined';
  blocked?: boolean; blockedByMe?: boolean; canRequest?: boolean;
}
export interface ChatEvent { type: 'conversation.updated'; conversation: Conversation; message: ChatMessage | null; hasUnread?: boolean; kind?: 'sent' | 'synced' | 'updated' | 'edited' | 'deleted' | 'cleared' | 'requested' | 'accepted' | 'declined' }
export interface HistoryPage { conversation: Conversation; messages: ChatMessage[]; hasMore: boolean }
export interface InboxPage { conversations: Conversation[]; next: { at: string; id: string; pinned?: boolean } | null; hasUnread?: boolean }
export type ConnectionStatus = 'connecting' | 'connected' | 'offline' | 'unavailable' | 'unconfigured' | 'error';
export type InboxStatus = 'loading' | 'ready' | 'error';

export function inboxView(connection: ConnectionStatus, inbox: InboxStatus, count: number) {
  if (count > 0) return 'list';
  if (connection === 'unconfigured') return 'unconfigured';
  if (connection === 'offline') return 'offline';
  if (connection === 'unavailable' || connection === 'error') return 'unavailable';
  if (inbox === 'error') return 'error';
  if (connection === 'connected' && inbox === 'ready') return 'empty';
  return 'loading';
}
export const compareIds = (one: string, two: string) => one.length - two.length || one.localeCompare(two);

// Server revisions prevent late history/ack frames from undoing a pin or read.
export function mergeConversation(rows: Conversation[], incoming: Conversation): Conversation[] {
  const previous = rows.find(row => row.id === incoming.id);
  if (previous && previous.version > incoming.version) return rows;
  return [...rows.filter(row => row.id !== incoming.id), incoming].sort((a, b) =>
    Number(!!b.pinned) - Number(!!a.pinned) || b.updatedAt.localeCompare(a.updatedAt) || compareIds(b.id, a.id));
}

// Replace a successful first page, while preserving live events that arrived
// during its request. A failed reload must never erase the last good inbox.
export function replaceInbox(rows: Conversation[], page: Conversation[], previous: Map<string, number>): Conversation[] {
  return page.reduce(mergeConversation, rows.filter(row => !previous.has(row.id) || row.version > previous.get(row.id)!));
}
export function mergeMessages(rows: ChatMessage[], incoming: ChatMessage[], boundary?: string): ChatMessage[] {
  const byId = new Map(rows.map(row => [row.id, row]));
  for (const message of incoming) {
    // Old retries outside the loaded window must not create holes in history.
    if (boundary && compareIds(message.id, boundary) < 0 && !byId.has(message.id)) continue;
    // A stale retry/history response must never resurrect deleted content.
    const previous = byId.get(message.id);
    if (!previous?.deleted && (message.deleted || (message.revision ?? 0) >= (previous?.revision ?? 0))) byId.set(message.id, message);
  }
  return [...byId.values()].sort((a, b) => compareIds(a.id, b.id));
}

export function replaceHistory(rows: ChatMessage[], page: ChatMessage[], previous: Map<string, number>): ChatMessage[] {
  // A fresh snapshot drops missed deletions but preserves tombstones and
  // messages/edits received while the read was in flight.
  return mergeMessages(rows.filter(row => row.deleted || row.hidden || !previous.has(row.id) ||
    (row.revision ?? 0) > previous.get(row.id)!), page);
}

export function websocketUrl(value: string, origin: string): string {
  const base = new URL(origin);
  const url = new URL(value, base);
  if (url.protocol === 'https:') url.protocol = 'wss:';
  if (url.protocol === 'http:') url.protocol = 'ws:';
  if (!['ws:', 'wss:'].includes(url.protocol) || (base.protocol === 'https:' && url.protocol !== 'wss:') ||
      url.username || url.password || url.search || url.hash || url.pathname !== '/ws/messenger/') throw new Error('invalid_endpoint');
  return url.href;
}
