// Keep the single-use URL fragment out of analytics, HTTP URLs and browser
// storage. Only the initial exchange uses it; later loads use an HttpOnly cookie.
let token: string | null = null;
let invalid = false;
let revision = 0;
const listeners = new Set<() => void>();

export function capturePasswordResetEntry() {
  if (window.location.pathname !== '/auth/reset' || !window.location.hash) return;
  const value = window.location.hash.slice(1);
  invalid = !/^[A-Za-z0-9_-]{43}$/.test(value);
  token = invalid ? null : value;
  window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
  revision++;
  listeners.forEach(listener => listener());
}

export const passwordResetEntry = () => ({ token, invalid });
export const clearPasswordResetEntry = () => { token = null; };
export const resetEntryRevision = () => revision;
export const watchResetEntry = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
