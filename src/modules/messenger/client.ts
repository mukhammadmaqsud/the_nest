import { api, ApiError, restoreSession } from '@/lib/api';
import { useAuthStore } from '@/store/useAuthStore';
import { websocketUrl, type ChatEvent, type ChatPerson, type ConnectionStatus, type HistoryPage } from './protocol';

export class ChatFailure extends Error {
  code: string;
  constructor(code: string) { super(code); this.code = code; }
}
type Pending = { resolve: (data: unknown) => void; reject: (error: Error) => void; timer: ReturnType<typeof setTimeout> };

export class MessengerClient {
  private socket: WebSocket | null = null;
  private stopped = false;
  private generation = 0;
  private attempts = 0;
  private ready = false;
  private connecting = false;
  private refreshed = false;
  private retry: ReturnType<typeof setTimeout> | undefined;
  private heartbeat: ReturnType<typeof setInterval> | undefined;
  private authTimeout: ReturnType<typeof setTimeout> | undefined;
  private stickerSupport: Set<string> | null = null;
  supportsSticker(id: string) { return this.stickerSupport?.has(id) ?? true; }
  private lastPong = 0;
  private pending = new Map<string, Pending>();
  private account: string;
  private onStatus: (status: ConnectionStatus) => void;
  private onReady: () => void;
  private onEvent: (event: ChatEvent) => void;

  constructor(account: string, onStatus: (status: ConnectionStatus) => void, onReady: () => void, onEvent: (event: ChatEvent) => void) {
    this.account = account; this.onStatus = onStatus; this.onReady = onReady; this.onEvent = onEvent;
  }
  start() { void this.connect(); }
  private current() { return !this.stopped && useAuthStore.getState().user?.id === this.account; }
  private status(value: ConnectionStatus) { this.onStatus(value); }
  private async connect() {
    if (!this.current() || this.connecting || this.ready) return;
    if (!navigator.onLine) { this.status('offline'); return; }
    this.connecting = true;
    const generation = ++this.generation;
    // Background retries keep the last failure visible until recovery succeeds.
    if (this.attempts === 0) this.status('connecting');
    try {
      const config = await api<{ websocketUrl: string; stickers?: string[] }>('/messenger/config/');
      if (!this.current() || generation !== this.generation) return;
      this.stickerSupport = Array.isArray(config.stickers) ? new Set(config.stickers) : null;
      const socket = new WebSocket(websocketUrl(config.websocketUrl, window.location.origin));
      this.socket = socket;
      this.authTimeout = setTimeout(() => socket.close(), 15_000);
      socket.onopen = () => {
        if (!this.current() || socket !== this.socket) { socket.close(); return; }
        socket.send(JSON.stringify({ action: 'authenticate', token: useAuthStore.getState().accessToken, stickerSet: 'everyday-v2' }));
      };
      socket.onmessage = event => {
        if (!this.current() || socket !== this.socket) return;
        let frame: Record<string, unknown>;
        try { frame = JSON.parse(event.data); } catch { socket.close(); return; }
        if (frame.type === 'ready' && frame.userId === this.account) {
          clearTimeout(this.authTimeout); this.ready = true; this.connecting = false; this.refreshed = false; this.attempts = 0; this.lastPong = Date.now();
          this.status('connected');
          this.heartbeat = setInterval(() => this.ping(), 25_000);
          this.onReady();
        } else if (frame.type === 'conversation.updated' && this.ready) {
          this.onEvent(frame as unknown as ChatEvent);
        } else if (frame.type === 'permissions.changed' && this.ready) {
          this.onReady();
        } else if (typeof frame.id === 'string') {
          const pending = this.pending.get(frame.id);
          if (!pending) return;
          clearTimeout(pending.timer); this.pending.delete(frame.id);
          if (frame.type === 'error') pending.reject(new ChatFailure(String(frame.code)));
          else pending.resolve(frame);
        }
      };
      socket.onclose = event => {
        if (socket !== this.socket) return;
        this.socket = null;
        this.reset();
        if (!this.current()) return;
        this.status(navigator.onLine ? 'unavailable' : 'offline');
        if (event.code === 4401) {
          if (this.refreshed) { this.status('error'); return; }
          this.refreshed = true; this.connecting = true;
          const refreshGeneration = this.generation;
          void restoreSession().then(() => {
            if (!this.current() || refreshGeneration !== this.generation) return;
            this.connecting = false; this.schedule();
          }).catch(() => {
            if (refreshGeneration !== this.generation) return;
            this.connecting = false;
            if (this.current()) this.status('error');
          });
        } else this.schedule();
      };
      socket.onerror = () => socket.close();
    } catch (error) {
      if (generation === this.generation && this.current()) {
        this.connecting = false;
        const details = error instanceof ApiError ? error.details : null;
        if (error instanceof ApiError && error.status === 503 && details && typeof details === 'object' && 'code' in details &&
            ['messenger_setup_required', 'messenger_unavailable'].includes(String(details.code))) {
          this.status('unconfigured');
          // Configuration needs an operator change; retrying every second cannot fix it.
          // Focus/online events check again after deployment without requiring reinstall.
          return;
        }
        this.status(navigator.onLine ? 'unavailable' : 'offline'); this.schedule();
      }
    }
  }
  private reset() {
    this.ready = false; this.connecting = false; this.generation++;
    clearInterval(this.heartbeat); clearTimeout(this.authTimeout);
    for (const pending of this.pending.values()) { clearTimeout(pending.timer); pending.reject(new ChatFailure('offline')); }
    this.pending.clear();
  }
  private schedule() {
    if (!this.current() || !navigator.onLine) return;
    clearTimeout(this.retry);
    this.retry = setTimeout(() => void this.connect(), Math.min(15_000, 800 * 2 ** Math.min(this.attempts++, 5)) + Math.random() * 300);
  }
  private ping() {
    if (!this.ready) return;
    void this.request('ping').then(() => { this.lastPong = Date.now(); }).catch(() => this.socket?.close());
  }
  offline = () => {
    if (!this.current()) return;
    this.reset(); clearTimeout(this.retry); this.status('offline');
    if (this.socket) { this.socket.onclose = null; this.socket.close(); this.socket = null; }
  };
  wake = () => {
    if (!this.current() || document.visibilityState === 'hidden') return;
    // Focus, visibility and a chat click may arrive together. Keep one handshake.
    if (this.connecting) return;
    if (this.ready && Date.now() - this.lastPong < 45_000) this.ping();
    else {
      // A backgrounded mobile socket can appear OPEN long after it has died.
      if (this.socket) { this.socket.onclose = null; this.socket.close(); this.socket = null; }
      this.reset(); clearTimeout(this.retry); void this.connect();
    }
  };
  async open(peerId: string, conversationId?: string): Promise<HistoryPage> {
    if (!this.current() || !navigator.onLine) throw new ChatFailure('offline');
    if (conversationId) return this.read<HistoryPage>('history', { conversationId });
    return this.command<HistoryPage>('open', { userId: peerId });
  }
  async command<T = Record<string, never>>(action: string, data: Record<string, unknown> = {}): Promise<T> {
    if (!this.current() || !navigator.onLine) throw new ChatFailure('offline');
    try {
      // A message is committed independently of the notification broker. Its
      // clientId makes a lost HTTP response safe to retry on either transport.
      const result = await api<T>('/messenger/action/', { method: 'POST', body: JSON.stringify({ ...data, action }) });
      if (!this.current()) throw new ChatFailure('offline');
      return result;
    } catch (error) {
      if (!this.current()) throw new ChatFailure('offline');
      if (error instanceof ApiError) {
        const details = error.details;
        const code = details && typeof details === 'object' && 'code' in details ? String(details.code) : '';
        throw new ChatFailure(error.status === 401 ? 'unauthorized' : error.status === 429 ? 'rate_limited' : error.status === 0 || error.status >= 500 || error.status === 404 && !code ? 'unavailable' : code || 'invalid');
      }
      throw error;
    }
  }
  async read<T>(action: 'inbox' | 'history', data: Record<string, unknown> = {}): Promise<T> {
    if (!this.current() || !navigator.onLine) throw new ChatFailure('offline');
    if (this.ready) {
      try { return await this.request<T>(action, data, 5_000); }
      catch (error) {
        if (!(error instanceof ChatFailure) || !['offline', 'timeout', 'unavailable'].includes(error.code)) throw error;
      }
    }
    if (!this.current() || !navigator.onLine) throw new ChatFailure('offline');
    const params = new URLSearchParams();
    if (data.before !== undefined) params.set('before', action === 'inbox' ? JSON.stringify(data.before) : String(data.before));
    const path = action === 'inbox' ? '/messenger/inbox/' : `/messenger/conversations/${encodeURIComponent(String(data.conversationId))}/history/`;
    try {
      const result = await api<T>(path + (params.size ? `?${params}` : ''));
      if (!this.current()) throw new ChatFailure('offline');
      return result;
    } catch (error) {
      if (!this.current()) throw new ChatFailure('offline');
      if (error instanceof ApiError) {
        const details = error.details;
        const code = details && typeof details === 'object' && 'code' in details ? String(details.code) : '';
        throw new ChatFailure(error.status === 401 ? 'unauthorized' : error.status === 429 ? 'rate_limited' : code || 'unavailable');
      }
      throw error;
    }
  }
  async search(query: string, signal?: AbortSignal): Promise<{ users: ChatPerson[] }> {
    if (!this.current() || !navigator.onLine) throw new ChatFailure('offline');
    if (this.ready) return this.request('search', { query });
    // People are a public-profile directory, independent of the chat transport.
    const result = await api<{ users: ChatPerson[] }>(`/messenger/people/?q=${encodeURIComponent(query)}`, { signal });
    if (!this.current()) throw new ChatFailure('offline');
    return result;
  }
  request<T = Record<string, never>>(action: string, data: Record<string, unknown> = {}, timeoutMs = 15_000): Promise<T> {
    if (!this.ready || this.socket?.readyState !== WebSocket.OPEN || !this.current()) return Promise.reject(new ChatFailure('offline'));
    const id = crypto.randomUUID();
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => { this.pending.delete(id); reject(new ChatFailure('timeout')); }, timeoutMs);
      this.pending.set(id, { resolve: value => resolve(value as T), reject, timer });
      try { this.socket!.send(JSON.stringify({ ...data, id, action })); }
      catch { clearTimeout(timer); this.pending.delete(id); reject(new ChatFailure('offline')); }
    });
  }
  stop() {
    this.stopped = true;
    clearTimeout(this.retry); this.reset();
    if (this.socket) { this.socket.onclose = null; this.socket.close(); this.socket = null; }
  }
}
