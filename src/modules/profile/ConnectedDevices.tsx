import { useCallback, useEffect, useState } from 'react';
import { Check, Laptop, LoaderCircle, RefreshCw, ShieldCheck, Smartphone } from 'lucide-react';
import { api } from '@/lib/api';
import { formatDate, t } from '@/i18n';
import { useAuthStore } from '@/store/useAuthStore';
import Modal from '@/components/ui/Modal';

interface Device { id: string; name: string; connectedAt: string; lastSeenAt: string; isCurrent: boolean; isPrimary: boolean; canRemove: boolean; canMakePrimary: boolean }
interface Devices { limit: number; canManage: boolean; items: Device[] }

function DeviceList({ owner }: { owner: string }) {
  const [data, setData] = useState<Devices | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [action, setAction] = useState<{ device: Device; primary: boolean } | null>(null);
  const load = useCallback(async (signal?: AbortSignal) => {
    try {
      const value = await api<Devices>('/account/devices/', { signal });
      if (!signal?.aborted && useAuthStore.getState().user?.id === owner) setData(value);
    } catch (failure) { if (!signal?.aborted && useAuthStore.getState().user?.id === owner) setError(failure instanceof Error ? failure.message : t('error.generic')); }
    finally { if (!signal?.aborted) setLoading(false); }
  }, [owner]);
  useEffect(() => {
    const controller = new AbortController();
    void api<Devices>('/account/devices/', { signal: controller.signal }).then(value => {
      if (!controller.signal.aborted && useAuthStore.getState().user?.id === owner) setData(value);
    }).catch(failure => {
      if (!controller.signal.aborted && useAuthStore.getState().user?.id === owner) setError(failure instanceof Error ? failure.message : t('error.generic'));
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [owner]);
  const confirm = async () => {
    if (!action || busy) return;
    setBusy(true); setError('');
    try {
      const value = await api<Devices>(`/account/devices/${action.device.id}/${action.primary ? 'primary/' : ''}`, { method: action.primary ? 'POST' : 'DELETE' });
      if (useAuthStore.getState().user?.id === owner) { setData(value); setAction(null); }
    } catch (failure) { if (useAuthStore.getState().user?.id === owner) setError(failure instanceof Error ? failure.message : t('error.generic')); }
    finally { setBusy(false); }
  };
  return <section className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-4 sm:p-6" aria-label={t('devices.title')}>
    <div className="flex items-start gap-3"><ShieldCheck size={21} className="mt-0.5 shrink-0 text-accent-soft" /><div className="min-w-0 flex-1"><h2 className="text-base font-medium text-zinc-200">{t('devices.title')}</h2><p className="mt-2 text-xs leading-6 text-zinc-400">{t('devices.intro')}</p></div><button type="button" disabled={loading || busy} className="app-icon-button" aria-label={t('devices.refresh')} onClick={() => { setLoading(true); setError(''); void load(); }}><RefreshCw size={17} className={loading ? 'motion-safe:animate-spin' : ''} /></button></div>
    {loading && !data && <p role="status" className="mt-4 flex items-center gap-2 text-xs text-zinc-400"><LoaderCircle size={15} className="motion-safe:animate-spin" />{t('devices.loading')}</p>}
    {error && !action && <p role="alert" className="mt-4 text-xs leading-6 text-rose-300">{error}</p>}
    {data && <>
      <div className="mt-4 divide-y divide-white/[0.06]">{data.items.map(device => {
        const Icon = /Android|iOS|iPadOS/.test(device.name) ? Smartphone : Laptop;
        return <article key={device.id} className="flex items-start gap-3 py-4"><Icon size={22} className="mt-1 shrink-0 text-zinc-400" /><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><h3 className="break-words text-sm font-medium text-zinc-200">{device.name === 'Browser' ? t('devices.browser') : device.name}</h3>{device.isCurrent && <span className="text-[11px] text-accent-soft">{t('devices.current')}</span>}{device.isPrimary && <span className="flex items-center gap-1 rounded-md bg-accent-muted px-2 py-1 text-[11px] text-accent-soft"><ShieldCheck size={12} />{t('devices.primary')}</span>}</div>
          <p className="mt-2 text-xs leading-5 text-zinc-500">{t('devices.connected', { date: formatDate(device.connectedAt, { dateStyle: 'medium' }) })}</p><p className="text-xs leading-5 text-zinc-500">{device.isCurrent ? t('devices.activeNow') : t('devices.lastActive', { date: formatDate(device.lastSeenAt, { dateStyle: 'medium', timeStyle: 'short' }) })}</p>
          {(device.canMakePrimary || device.canRemove) && <div className="mt-2 flex flex-wrap gap-1">{device.canMakePrimary && <button type="button" disabled={busy || loading} className="min-h-11 rounded-lg px-2 text-left text-xs text-accent-soft hover:bg-white/[0.04]" onClick={() => setAction({ device, primary: true })}>{t('devices.makePrimary')}</button>}{device.canRemove && <button type="button" disabled={busy || loading} className="min-h-11 rounded-lg px-2 text-left text-xs text-rose-300 hover:bg-white/[0.04]" onClick={() => setAction({ device, primary: false })}>{t('devices.remove')}</button>}</div>}
        </div></article>;
      })}</div>
      <p className="border-t border-white/[0.06] pt-3 text-xs leading-6 text-zinc-500">{t('devices.primaryHint')}</p>
      {!data.canManage && <p className="mt-2 text-xs leading-6 text-zinc-500">{t(data.items.some(device => device.isPrimary) ? 'devices.primaryLockedHint' : 'devices.waitHint')}</p>}
      <p className="mt-2 text-[11px] leading-5 text-zinc-500">{t('devices.browserHint')}</p>
    </>}
    {action && <Modal compact title={t(action.primary ? 'devices.makePrimary' : 'devices.remove')} onClose={() => { if (!busy) { setAction(null); setError(''); } }}><p className="text-sm font-medium text-zinc-200">{action.device.name}</p><p className="mt-3 text-sm leading-6 text-zinc-400">{t(action.primary ? 'devices.confirmPrimary' : 'devices.confirmRemove')}</p>{error && <p role="alert" className="mt-3 text-xs leading-6 text-rose-300">{error}</p>}<div className="mt-5 flex justify-end gap-2"><button type="button" disabled={busy} className="app-button app-button-secondary" onClick={() => { setAction(null); setError(''); }}>{t('Cancel')}</button><button type="button" disabled={busy} className="app-button app-button-primary" onClick={() => { void confirm(); }}>{busy ? <LoaderCircle size={16} className="motion-safe:animate-spin" /> : <Check size={16} />}{t('Confirm')}</button></div></Modal>}
  </section>;
}

export default function ConnectedDevices() {
  const owner = useAuthStore(state => state.user?.id);
  return owner ? <DeviceList key={owner} owner={owner} /> : null;
}
