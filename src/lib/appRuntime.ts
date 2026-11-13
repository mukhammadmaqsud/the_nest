// App mode affects navigation only. It never grants access to an account.
const key = 'anordesk:installed-window';
const query = '(display-mode: standalone), (display-mode: minimal-ui)';
let remembered = false;

export function isInstalledApp(): boolean {
  if (typeof window === 'undefined') return false;
  const standalone = (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
  if (standalone || window.matchMedia?.(query).matches) return true;
  if (remembered) return true;
  if (window.location.pathname === '/') return false;
  try { return window.sessionStorage.getItem(key) === '1'; } catch { return false; }
}

// Keep only this window in app mode, including OAuth callbacks and reloads.
// An ordinary browser tab must still be able to browse the public website.
export function captureAppRuntime(): void {
  if (typeof window === 'undefined') return;
  // A fresh public browser visit exits any stale app/OAuth navigation context.
  // Actual installed windows are still recognised by their display mode.
  if (!remembered && window.location.pathname === '/' && !(window.navigator as Navigator & { standalone?: boolean }).standalone && !window.matchMedia?.(query).matches) {
    remembered = false;
    try { window.sessionStorage.removeItem(key); } catch { /* Restricted storage. */ }
    return;
  }
  const params = new URLSearchParams(window.location.search);
  const path = window.location.pathname.replace(/\/+$/, '');
  const launched = path === '/app' && params.get('launch') === 'installed';
  const returned = path === '/auth' && params.get('app') === '1';
  if (!isInstalledApp() && !launched && !returned) return;
  remembered = true;
  try { window.sessionStorage.setItem(key, '1'); } catch { /* Restricted storage: retain in memory. */ }
}

export function watchAppRuntime(listener: () => void) {
  captureAppRuntime();
  const media = window.matchMedia(query);
  const changed = () => { captureAppRuntime(); listener(); };
  media.addEventListener('change', changed);
  window.addEventListener('pageshow', changed);
  return () => { media.removeEventListener('change', changed); window.removeEventListener('pageshow', changed); };
}

export function registerAppWorker(): void {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator) || /^\/chat(?:\/|$)/.test(window.location.pathname)) return;
  if (window.__anordeskInstallBootstrap?.worker) return;
  void navigator.serviceWorker.register('/app-sw.js', { scope: '/', updateViaCache: 'none' }).catch(() => {});
}
