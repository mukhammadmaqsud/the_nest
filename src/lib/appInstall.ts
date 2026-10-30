type InstallPrompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> };
export type InstallResult = 'accepted' | 'dismissed' | 'unavailable' | 'unsupported' | 'failed' | 'busy' | 'installed' | 'retry';
declare global {
  interface Window {
    __anordeskInstallBootstrap?: { prompt: InstallPrompt | null; installed: boolean; worker: Promise<unknown> | null; release?: () => void };
  }
}
type InstallState = { ready: boolean; canInstall: boolean; installed: boolean; installing: boolean };
const initial: InstallState = { ready: false, canInstall: false, installed: false, installing: false };
let state = initial;
let prompt: InstallPrompt | null = null;
let nativeOfferSeen = false;
let listening = false;
const listeners = new Set<() => void>();
const update = (values: Partial<InstallState>) => { state = { ...state, ...values }; listeners.forEach(listener => listener()); };

// Capture the one-shot browser event before session restoration or lazy routes
// finish loading. Navigating away from the landing must not lose the prompt.
export function listenForAppInstall(): void {
  if (listening || typeof window === 'undefined') return;
  listening = true;
  window.addEventListener('beforeinstallprompt', event => {
    if (typeof (event as InstallPrompt).prompt !== 'function') return;
    event.preventDefault(); prompt = event as InstallPrompt; nativeOfferSeen = true; update({ canInstall: true, installed: false });
  });
  window.addEventListener('appinstalled', () => { prompt = null; update({ canInstall: false, installed: true }); });
  const early = window.__anordeskInstallBootstrap;
  early?.release?.();
  if (early?.installed) update({ installed: true });
  else if (early?.prompt) { prompt = early.prompt; nativeOfferSeen = true; update({ canInstall: true, installed: false }); }
  if (early) { early.prompt = null; delete early.release; }
  update({ ready: true });
  const navigator = window.navigator as Navigator & { getInstalledRelatedApps?: () => Promise<{ platform: string; id?: string; url?: string }[]> };
  if (navigator?.getInstalledRelatedApps) void navigator.getInstalledRelatedApps().then(apps => {
    // A fresh native install offer is more authoritative than a cached
    // related-app result. Never discard an available installation prompt.
    if (nativeOfferSeen) return;
    const id = new URL('/', window.location.origin).href;
    const manifest = new URL('/manifest.webmanifest', window.location.origin).href;
    if (apps.some(app => app.platform === 'webapp' && (app.id === id || !app.id && app.url === manifest))) { prompt = null; update({ installed: true, canInstall: false }); }
  }).catch(() => {});
}

// A click can precede Chrome's offer while its worker is becoming ready. Wait
// briefly inside that click's transient activation, rather than opening help.
const awaitOffer = () => new Promise<void>(resolve => {
  const finish = () => { clearTimeout(timer); listeners.delete(ready); resolve(); };
  const ready = () => { if (prompt || state.installed) finish(); };
  const timer = setTimeout(finish, 3000);
  listeners.add(ready);
});

export const appInstall = {
  getSnapshot: () => state,
  getServerSnapshot: () => initial,
  subscribe: (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; },
  install: async (): Promise<InstallResult> => {
    if (state.installing) return 'busy';
    if (state.installed) return 'installed';
    const entryPath = window.location?.pathname;
    update({ installing: true });
    try {
      if (!prompt && !('onbeforeinstallprompt' in window)) return 'unsupported';
      if (!prompt) await awaitOffer();
      if (state.installed) return 'installed';
      if (window.location?.pathname !== entryPath) return 'unavailable';
      const current = prompt;
      if (!current) return 'unavailable';
      if (window.navigator?.userActivation && !window.navigator.userActivation.isActive) return 'retry';
      prompt = null; update({ canInstall: false });
      // Do not await anything before prompt() when the offer is already ready.
      await current.prompt();
      return (await current.userChoice).outcome;
    }
    catch { return 'failed'; }
    finally { update({ installing: false }); }
  },
};
