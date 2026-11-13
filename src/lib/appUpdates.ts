export type AppUpdateError = 'check' | 'save' | 'unsaved';
export interface AppUpdateState {
  availableVersion: string | null;
  checking: boolean;
  reloading: boolean;
  checked: boolean;
  error: AppUpdateError | null;
}

export async function fetchAppVersion(): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);
  try {
    const response = await fetch('/app-version.json', { cache: 'no-store', credentials: 'omit', signal: controller.signal });
    if (!response.ok || !response.headers.get('Content-Type')?.includes('application/json')) throw new Error('check');
    const data: unknown = await response.json();
    if (!data || typeof data !== 'object' || !('version' in data) || typeof data.version !== 'string' || !/^[a-zA-Z0-9._-]{1,80}$/.test(data.version)) throw new Error('check');
    return data.version;
  } finally { clearTimeout(timer); }
}

export function createAppUpdates(options: { currentVersion: string; fetchVersion: () => Promise<string>; beforeReload: () => Promise<void>; reload: () => void }) {
  let state: AppUpdateState = { availableVersion: null, checking: false, reloading: false, checked: false, error: null };
  const listeners = new Set<() => void>();
  const set = (values: Partial<AppUpdateState>) => { state = { ...state, ...values }; listeners.forEach(listener => listener()); };
  let checking: Promise<boolean> | null = null;
  let refreshing: Promise<void> | null = null;
  const check = () => {
    if (checking) return checking;
    set({ checking: true, error: null });
    checking = (async () => {
      try {
        const version = await Promise.resolve().then(options.fetchVersion);
        set({ availableVersion: version === options.currentVersion ? null : version, checked: true });
        return true;
      } catch {
        // Losing connectivity does not hide an update already found.
        set({ error: 'check' });
        return false;
      } finally { checking = null; set({ checking: false }); }
    })();
    return checking;
  };
  const refresh = () => {
    if (refreshing) return refreshing;
    set({ reloading: true, error: null });
    refreshing = (async () => {
      try {
        if (!await check()) return;
        await options.beforeReload();
        options.reload();
      } catch (error) {
        set({ error: error instanceof Error && error.message === 'unsaved' ? 'unsaved' : 'save' });
      } finally { refreshing = null; set({ reloading: false }); }
    })();
    return refreshing;
  };
  return { getSnapshot: () => state, subscribe: (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; }, check, refresh };
}

export function watchAppUpdates(check: () => Promise<boolean>, currentWindow: Window = window, currentDocument: Document = document) {
  let lastCheck = -Infinity;
  const wake = () => {
    if (currentDocument.visibilityState === 'hidden' || Date.now() - lastCheck < 30_000) return;
    lastCheck = Date.now();
    void check();
  };
  currentWindow.addEventListener('focus', wake);
  currentWindow.addEventListener('pageshow', wake);
  currentWindow.addEventListener('online', wake);
  currentDocument.addEventListener('visibilitychange', wake);
  const interval = currentWindow.setInterval(wake, 5 * 60_000);
  wake();
  return () => {
    currentWindow.removeEventListener('focus', wake);
    currentWindow.removeEventListener('pageshow', wake);
    currentWindow.removeEventListener('online', wake);
    currentDocument.removeEventListener('visibilitychange', wake);
    currentWindow.clearInterval(interval);
  };
}
