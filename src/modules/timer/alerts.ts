import { t } from '@/i18n';
import type { TimerCompletion } from '@/store/useTimerStore';

type Preferences = { sound: boolean; notifications: boolean; keepAwake: boolean };
const defaults: Preferences = { sound: true, notifications: true, keepAwake: false };
const key = 'anordesk-timer-alerts-v1';
function readPreferences(): Preferences {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? 'null');
    return { sound: saved?.sound !== false, notifications: saved?.notifications !== false, keepAwake: saved?.keepAwake === true };
  } catch { return defaults; }
}
let preferences = readPreferences();
const listeners = new Set<() => void>();
export const timerAlerts = {
  getSnapshot: () => preferences,
  getServerSnapshot: () => defaults,
  subscribe: (listener: () => void) => {
    listeners.add(listener);
    const changed = (event: StorageEvent) => { if (event.key === key) { preferences = readPreferences(); listener(); } };
    if (typeof window !== 'undefined') window.addEventListener('storage', changed);
    return () => { listeners.delete(listener); if (typeof window !== 'undefined') window.removeEventListener('storage', changed); };
  },
  update: (patch: Partial<Preferences>) => {
    preferences = { ...preferences, ...patch };
    try { localStorage.setItem(key, JSON.stringify(preferences)); } catch { /* Device-only memory fallback. */ }
    if (!preferences.sound) stopTimerSound();
    listeners.forEach(listener => listener());
  },
};

let audio: AudioContext | null = null;
const tones = new Set<OscillatorNode>();
let alarm: ReturnType<typeof setInterval> | undefined;

/** Must run synchronously from Start/test clicks; never request permissions on load. */
export function prepareTimerSound(): Promise<boolean> {
  if (!preferences.sound || typeof window === 'undefined') return Promise.resolve(false);
  const Constructor = window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Constructor) return Promise.resolve(false);
  try {
    if (!audio || audio.state === 'closed') audio = new Constructor();
    // Calling resume inside the user gesture unlocks later completion playback.
    return audio.resume().then(() => audio?.state === 'running', () => false);
  } catch { /* Visual/native notifications remain available without Web Audio. */ }
  return Promise.resolve(false);
}

export function stopTimerSound(): void {
  clearInterval(alarm); alarm = undefined;
  stopTones();
}
function stopTones(): void {
  for (const tone of tones) { try { tone.stop(); } catch { /* Already ended. */ } }
  tones.clear();
}

export function playTimerSound(): boolean {
  if (!preferences.sound || !audio || audio.state !== 'running') return false;
  stopTones();
  try {
    const context = audio;
    // A finite, clearly audible three-note chime; no network/audio dependency.
    [659.25, 783.99, 987.77, 659.25, 783.99, 987.77].forEach((frequency, index) => {
      const tone = context.createOscillator();
      const gain = context.createGain();
      const start = context.currentTime + index * .23;
      tone.type = 'sine'; tone.frequency.value = frequency;
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(.22, start+.018);
      gain.gain.exponentialRampToValueAtTime(.001, start+.2);
      tone.connect(gain); gain.connect(context.destination); tones.add(tone);
      tone.onended = () => { tones.delete(tone); tone.disconnect(); gain.disconnect(); };
      tone.start(start); tone.stop(start+.22);
    });
    return true;
  } catch { stopTimerSound(); return false; }
}

export function startTimerAlarm(valid: () => boolean): boolean {
  stopTimerSound();
  if (!valid() || !playTimerSound()) return false;
  const until = Date.now() + 60_000;
  alarm = setInterval(() => {
    if (!valid() || !preferences.sound || Date.now() >= until || !playTimerSound()) stopTimerSound();
  }, 4000);
  return true;
}

export const notificationPermission = (): NotificationPermission | 'unsupported' => {
  if (typeof window === 'undefined' || !('Notification' in window) || !window.isSecureContext) return 'unsupported';
  return Notification.permission;
};

export async function enableTimerNotifications(): Promise<NotificationPermission | 'unsupported'> {
  const current = notificationPermission();
  if (current === 'unsupported' || current === 'denied') return current;
  try {
    const permission = current === 'granted' ? current : await Notification.requestPermission();
    if (permission === 'granted') timerAlerts.update({ notifications: true });
    listeners.forEach(listener => listener());
    return permission;
  } catch { return current; }
}

export function completionCopy(event: TimerCompletion) {
  return { title: t(event.mode === 'pomodoro' ? 'timerAlert.focusTitle' : 'timerAlert.breakTitle'),
    body: t(event.mode === 'pomodoro' ? 'timerAlert.focusBody' : 'timerAlert.breakBody') };
}

const seen = new Set<string>();
const desktopNotifications = new Map<string, Notification>();
const notificationTag = (account: string, id: string) => `anordesk-timer-${account}-${id}`;

export async function closeTimerNotification(account: string, id: string): Promise<void> {
  const tag = notificationTag(account, id);
  desktopNotifications.get(tag)?.close(); desktopNotifications.delete(tag);
  try {
    const registration = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration('/') : undefined;
    for (const notification of await registration?.getNotifications({ tag }) ?? []) notification.close();
  } catch { /* Acknowledgement still clears the in-app notice. */ }
}
async function claim(account: string, id: string, valid: () => boolean): Promise<boolean> {
  const receiptKey = `anordesk-timer-delivered-${account}`;
  const acquire = () => {
    if (!valid() || seen.has(receiptKey+id)) return false;
    try {
      const saved = JSON.parse(localStorage.getItem(receiptKey) ?? '[]');
      const ids: string[] = Array.isArray(saved) ? saved.filter(value => typeof value === 'string') : [];
      if (ids.includes(id)) return false;
      localStorage.setItem(receiptKey, JSON.stringify([...ids.slice(-19), id]));
    } catch { /* Restricted storage: still deduplicate within this window. */ }
    seen.add(receiptKey+id);
    if (seen.size > 100) seen.delete(seen.values().next().value!);
    return true;
  };
  if (typeof navigator !== 'undefined' && navigator.locks) {
    try { return await navigator.locks.request('anordesk-timer-alert-'+account, acquire); }
    catch { return acquire(); }
  }
  return acquire();
}

export async function deliverTimerCompletion(event: TimerCompletion, account: string, valid: () => boolean = () => true): Promise<void> {
  // Old completions still get an in-app notice. Don't ring hours-old alarms on
  // a cold reopening or after restoring a previous device's workspace.
  const age = Date.now()-event.deadline;
  if (age < 0 || age > 120_000 || !valid()) return;
  if (preferences.sound && audio && audio.state !== 'running') {
    // Some background browsers leave resume() pending until another gesture.
    // That must never prevent the independently permitted OS notification.
    let timeout: ReturnType<typeof setTimeout> | undefined;
    try { await Promise.race([prepareTimerSound(), new Promise(resolve => { timeout = setTimeout(resolve, 200); })]); }
    finally { clearTimeout(timeout); }
  }
  const canSound = preferences.sound && audio?.state === 'running';
  const canNotify = preferences.notifications && notificationPermission() === 'granted';
  // Notification permission is shared by tabs; an unarmed tab otherwise wins
  // the receipt and suppresses the audible alarm in the learner's active tab.
  if (!canSound && canNotify) await new Promise(resolve => setTimeout(resolve, 250));
  if (!canSound && !canNotify || !await claim(account, event.id, valid) || !valid()) return;
  const played = startTimerAlarm(valid);
  if (!preferences.notifications || notificationPermission() !== 'granted') return;
  const { title, body } = completionCopy(event);
  const options: NotificationOptions = { body, tag: notificationTag(account, event.id), icon: '/app-icon-192.png',
    badge: '/app-icon-192.png', silent: !preferences.sound || played, requireInteraction: true, data: { kind: 'timer' } };
  try {
    const registration = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration('/') : undefined;
    if (!valid()) return;
    if (registration?.active) await registration.showNotification(title, options);
    else {
      const notification = new Notification(title, options);
      if (desktopNotifications.size >= 20) {
        const oldest = desktopNotifications.keys().next().value!;
        desktopNotifications.get(oldest)?.close(); desktopNotifications.delete(oldest);
      }
      desktopNotifications.set(options.tag!, notification);
      notification.onclick = () => { window.focus(); window.dispatchEvent(new Event('anordesk:timer-open')); notification.close(); };
    }
  } catch { /* OS/browser permission or DND can prevent native delivery; the in-app notice remains. */ }
}
