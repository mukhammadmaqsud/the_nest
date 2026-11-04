import { useAuthStore } from '@/store/useAuthStore';
import { allStickerIds, type ChatMessage, type Conversation, type FocusStickerData, type StickerId } from './protocol';

export interface QueuedMessage {
  clientId: string; conversationId: string; body: string; sticker: StickerId | '';
  createdAt: string; failed: boolean; day?: string; stickerData?: FocusStickerData;
}
export interface ChatSnapshot { conversations: Conversation[]; messages: Record<string, ChatMessage[]> }
const age = 7 * 86_400_000;
let opening: Promise<IDBDatabase> | undefined;
function database() {
  return opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('anordesk-messenger-v1', 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      db.createObjectStore('snapshots', { keyPath: 'account' });
      const outbox = db.createObjectStore('outbox', { keyPath: 'id' });
      outbox.createIndex('account', 'account');
    };
    request.onsuccess = () => { request.result.onversionchange = () => { request.result.close(); opening = undefined; }; resolve(request.result); };
    request.onerror = () => { opening = undefined; reject(request.error); };
  });
}
function transaction<T>(db: IDBDatabase, store: string, mode: IDBTransactionMode, work: (store: IDBObjectStore, done: (value: T) => void) => void) {
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(store, mode);
    let result: T;
    tx.oncomplete = () => resolve(result);
    tx.onerror = tx.onabort = () => reject(tx.error ?? new Error('storage_unavailable'));
    work(tx.objectStore(store), value => { result = value; });
  });
}
const current = (account: string) => useAuthStore.getState().user?.id === account;
const fresh = (value: number) => Number.isFinite(value) && value <= Date.now() && Date.now() - value < age;
export async function readSnapshot(account: string): Promise<ChatSnapshot | null> {
  try {
    const db = await database();
    const row = await transaction<{ savedAt: number; value: ChatSnapshot } | undefined>(db, 'snapshots', 'readonly', (store, done) => { store.get(account).onsuccess = event => done((event.target as IDBRequest).result); });
    return current(account) && row && fresh(row.savedAt) && Array.isArray(row.value?.conversations) ? row.value : null;
  } catch { return null; }
}
export async function saveSnapshot(account: string, value: ChatSnapshot) {
  try {
    const db = await database();
    if (!current(account)) return;
    const conversations = value.conversations.slice(0, 30);
    const messages = Object.fromEntries(conversations.map(row => [row.id, (value.messages[row.id] ?? []).slice(-40)]));
    await transaction(db, 'snapshots', 'readwrite', store => { store.put({ account, savedAt: Date.now(), value: { conversations, messages } }); });
  } catch { /* Online chat remains usable when local storage is denied/full. */ }
}
export async function readOutbox(account: string): Promise<QueuedMessage[]> {
  const db = await database();
  const rows = await transaction<{ item: QueuedMessage; savedAt: number }[]>(db, 'outbox', 'readonly', (store, done) => {
    store.index('account').getAll(account).onsuccess = event => done((event.target as IDBRequest).result);
  });
  if (!current(account)) return [];
  return rows.filter(row => fresh(row.savedAt) && typeof row.item?.body === 'string' && row.item.body.length <= 4000 &&
    typeof row.item.clientId === 'string' && /^[0-9a-f-]{36}$/i.test(row.item.clientId) && /^\d+$/.test(row.item.conversationId) &&
    (!row.item.sticker || allStickerIds.includes(row.item.sticker))).map(row => row.item).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}
export async function queueMessage(account: string, item: QueuedMessage) {
  const db = await database();
  if (!current(account)) throw new Error('account_changed');
  return transaction<boolean>(db, 'outbox', 'readwrite', (store, done) => {
    const cursor = store.index('account').openCursor(account);
    let count = 0;
    cursor.onsuccess = event => {
      const row = (event.target as IDBRequest<IDBCursorWithValue | null>).result;
      if (row) {
        if (!fresh(row.value.savedAt)) row.delete(); else count++;
        row.continue(); return;
      }
      const id = `${account}:${item.clientId}`;
      store.get(id).onsuccess = event => {
        if (count >= 100 && !(event.target as IDBRequest).result) { done(false); return; }
        store.put({ id, account, savedAt: Date.now(), item }); done(true);
      };
    };
  });
}
export async function removeQueued(account: string, clientId: string) {
  const db = await database();
  await transaction(db, 'outbox', 'readwrite', store => { store.delete(`${account}:${clientId}`); });
}
export async function forgetChatDevice(account: string) {
  try {
    const db = await database();
    await transaction(db, 'snapshots', 'readwrite', store => { store.delete(account); });
    await transaction(db, 'outbox', 'readwrite', store => {
      store.index('account').openCursor(account).onsuccess = event => {
        const cursor = (event.target as IDBRequest<IDBCursorWithValue | null>).result;
        if (cursor) { cursor.delete(); cursor.continue(); }
      };
    });
  } catch { /* No device cache to remove. */ }
}
useAuthStore.subscribe((state, previous) => {
  if (previous.user && state.user?.id !== previous.user.id) void forgetChatDevice(previous.user.id);
});
