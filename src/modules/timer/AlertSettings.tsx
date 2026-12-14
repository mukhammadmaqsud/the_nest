import { useEffect, useState, useSyncExternalStore } from 'react';
import { Bell, Check, Volume2 } from 'lucide-react';
import { t } from '@/i18n';
import { enableTimerNotifications, notificationPermission, playTimerSound, prepareTimerSound, stopTimerSound, timerAlerts } from './alerts';

export function NotificationControl() {
  const prefs = useSyncExternalStore(timerAlerts.subscribe, timerAlerts.getSnapshot, timerAlerts.getServerSnapshot);
  const [permission, setPermission] = useState(notificationPermission);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const refresh = () => setPermission(notificationPermission());
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => { window.removeEventListener('focus', refresh); document.removeEventListener('visibilitychange', refresh); };
  }, []);
  if (permission === 'unsupported') return <p className="text-xs leading-5 text-zinc-400">{t('timerAlert.unsupported')}</p>;
  if (permission === 'denied') return <p className="text-xs leading-5 text-zinc-400">{t('timerAlert.blocked')}</p>;
  const enabled = permission === 'granted' && prefs.notifications;
  if (permission === 'granted') return <input type="checkbox" role="switch" className="app-switch" aria-label={t('timerSettings.browserNotifications')} checked={prefs.notifications} onChange={event => timerAlerts.update({ notifications: event.target.checked })} />;
  return <button type="button" disabled={busy} onClick={() => {
    if (enabled) { timerAlerts.update({ notifications: false }); return; }
    prepareTimerSound(); setBusy(true);
    void enableTimerNotifications().then(setPermission).finally(() => setBusy(false));
  }} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-2 text-xs text-zinc-400 hover:bg-white/5 hover:text-zinc-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-soft" aria-pressed={enabled}>
    {enabled ? <Check size={15} /> : <Bell size={15} />}{t(enabled ? 'timerAlert.enabled' : 'timerAlert.enable')}
  </button>;
}

export default function AlertSettings() {
  const prefs = useSyncExternalStore(timerAlerts.subscribe, timerAlerts.getSnapshot, timerAlerts.getServerSnapshot);
  const [testFailed, setTestFailed] = useState(false);
  const wakeSupported = typeof navigator !== 'undefined' && 'wakeLock' in navigator;
  return <div>
    <h3 className="settings-section-title">{t('timerAlert.settings')}</h3>
    <label className="settings-row"><span>{t('timerAlert.sound')}<small>{t('timerAlert.repeats')}</small></span><input type="checkbox" className="app-switch" role="switch" checked={prefs.sound} onChange={event => timerAlerts.update({ sound: event.target.checked })} /></label>
    <div className="flex items-center justify-between gap-4 border-b border-[var(--ui-border)] py-3"><span className="text-sm text-zinc-300">{t('timerSettings.browserNotifications')}</span><NotificationControl /></div>
    {wakeSupported && <label className="settings-row"><span>{t('timerAlert.keepAwake')}</span><input type="checkbox" className="app-switch" role="switch" checked={prefs.keepAwake} onChange={event => timerAlerts.update({ keepAwake: event.target.checked })} /></label>}
    <button type="button" disabled={!prefs.sound} onClick={() => { stopTimerSound(); void prepareTimerSound().then(ready => setTestFailed(!ready || !playTimerSound())); }} className="app-button app-button-secondary mt-5 disabled:opacity-40"><Volume2 size={15} />{t('timerAlert.test')}</button>
    {testFailed && <p role="status" className="settings-hint text-amber-200">{t('timerAlert.soundBlocked')}</p>}
    <p className="settings-hint">{t('timerAlert.backgroundHint')}</p>
  </div>;
}
