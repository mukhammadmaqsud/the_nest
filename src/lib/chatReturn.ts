const key = 'anordesk-chat-return';
const allowed = (value: unknown): value is string => typeof value === 'string' && /^\/chat(?:\/(?:profile|u\/[a-z0-9_-]{1,40}))?\/?$/.test(value);
export function rememberChatReturn(path: string) { try { if (allowed(path)) sessionStorage.setItem(key, path); } catch { /* Optional navigation preference. */ } }
export function pendingChatReturn() { try { const path = sessionStorage.getItem(key); return allowed(path) ? path : null; } catch { return null; } }
export function clearChatReturn() { try { sessionStorage.removeItem(key); } catch { /* Optional navigation preference. */ } }
