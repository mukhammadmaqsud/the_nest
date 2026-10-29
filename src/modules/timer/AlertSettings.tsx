import { useEffect, useState, useSyncExternalStore } from 'react';
import { Bell, Check, Volume2 } from 'lucide-react';
import { t } from '@/i18n';
import { enableTimerNotifications, notificationPermission, playTimerSound, prepareTimerSound, timerAlerts } from './alerts';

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
  if (permission === 'unsupported') return <p className="text-xs leading-5 text-zinc-500">{t('timerAlert.unsupported')}</p>;
  if (permission === 'denied') return <p className="text-xs leading-5 text-zinc-400">{t('timerAlert.blocked')}</p>;
  const enabled = permission === 'granted' && prefs.notifications;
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
  return <div className="mt-5 border-t border-white/10 pt-4">
    <h3 className="text-sm font-medium text-zinc-200">{t('timerAlert.settings')}</h3>
    <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
      <label className="flex min-h-11 items-center gap-3 text-sm text-zinc-300"><input type="checkbox" className="app-switch" role="switch" checked={prefs.sound} onChange={event => timerAlerts.update({ sound: event.target.checked })} />{t('timerAlert.sound')}</label>
      <button type="button" disabled={!prefs.sound} onClick={() => { void prepareTimerSound().then(ready => setTestFailed(!ready || !playTimerSound())); }} className="app-button app-button-secondary disabled:opacity-40"><Volume2 size={15} />{t('timerAlert.test')}</button>
    </div>
    {testFailed && <p role="status" className="mt-2 text-xs leading-5 text-amber-200">{t('timerAlert.soundBlocked')}</p>}
    {wakeSupported && <label className="mt-2 flex min-h-11 items-center gap-3 text-sm text-zinc-300"><input type="checkbox" className="app-switch" role="switch" checked={prefs.keepAwake} onChange={event => timerAlerts.update({ keepAwake: event.target.checked })} /><span>{t('timerAlert.keepAwake')}</span></label>}
    <p className="mt-3 text-xs leading-5 text-zinc-500">{t('timerAlert.backgroundHint')}</p>
  </div>;
}
