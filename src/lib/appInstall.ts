type InstallPrompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> };
type InstallState = { canInstall: boolean; installed: boolean; installing: boolean };
const initial: InstallState = { canInstall: false, installed: false, installing: false };
let state = initial;
let prompt: InstallPrompt | null = null;
let listening = false;
const listeners = new Set<() => void>();
const update = (values: Partial<InstallState>) => { state = { ...state, ...values }; listeners.forEach(listener => listener()); };

// Capture the one-shot browser event before session restoration or lazy routes
// finish loading. Navigating away from the landing must not lose the prompt.
export function listenForAppInstall(): void {
  if (listening || typeof window === 'undefined') return;
  listening = true;
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault(); prompt = event as InstallPrompt; update({ canInstall: true });
  });
  window.addEventListener('appinstalled', () => { prompt = null; update({ canInstall: false, installed: true }); });
}

export const appInstall = {
  getSnapshot: () => state,
  getServerSnapshot: () => initial,
  subscribe: (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; },
  install: async () => {
    const current = prompt;
    if (!current || state.installing) return;
    prompt = null; update({ canInstall: false, installing: true });
    try { await current.prompt(); await current.userChoice; }
    catch { /* A later click can show browser-specific instructions. */ }
    finally { update({ installing: false }); }
  },
};
