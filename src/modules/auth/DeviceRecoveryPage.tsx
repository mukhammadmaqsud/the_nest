import { useEffect, useState } from 'react';
import { Laptop, ShieldCheck } from 'lucide-react';
import GoogleSignInButton from '@/components/GoogleSignInButton';
import Logo from '@/components/ui/Logo';
import { t } from '@/i18n';
import { api, ApiError } from '@/lib/api';
import { useAuthStore, type AuthUser } from '@/store/useAuthStore';

type Recovery = { email: string; devices: { name: string; isPrimary: boolean }[] };

export default function DeviceRecoveryPage({ onRecovered, onCancel }: { onRecovered: (user: AuthUser) => void; onCancel: () => void }) {
  const [recovery, setRecovery] = useState<Recovery | null>(null);
  const [error, setError] = useState('');
  const [expired, setExpired] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [retry, setRetry] = useState(0);
  const recoverDevices = useAuthStore(state => state.recoverDevices);
  useEffect(() => {
    let alive = true;
    void api<Recovery>('/auth/devices/recovery/').then(data => {
      if (alive) setRecovery(data);
    }).catch(failure => {
      if (!alive) return;
      setError(failure instanceof Error ? failure.message : t('error.generic'));
      setExpired(failure instanceof ApiError && [401, 409].includes(failure.status));
    }).finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [retry]);

  const confirm = async () => {
    setBusy(true); setError('');
    try { onRecovered(await recoverDevices()); }
    catch (failure) {
      setError(failure instanceof Error ? failure.message : t('error.generic'));
      setExpired(failure instanceof ApiError && [401, 409].includes(failure.status));
    } finally { setBusy(false); }
  };
  const cancel = async () => {
    setBusy(true);
    try { await api('/auth/devices/recovery/', { method: 'DELETE' }); onCancel(); }
    catch (failure) { setError(failure instanceof Error ? failure.message : t('error.generic')); }
    finally { setBusy(false); }
  };
  return <main className="auth-page brand-pomegranate">
    <section className="auth-form" aria-labelledby="device-recovery-title">
      <Logo iconClassName="h-9 w-9" className="mb-8" />
      <h1 id="device-recovery-title" className="text-2xl font-semibold tracking-tight text-white">{t('devices.recoveryTitle')}</h1>
      {loading && <p role="status" className="mt-5 text-sm text-zinc-400">{t('devices.loading')}</p>}
      {error && <p role="alert" className="mt-5 rounded-xl bg-red-400/10 p-3 text-sm leading-6 text-red-200">{error}</p>}
      {recovery && !expired && <>
        <p className="mt-3 flex items-center gap-2 text-sm text-zinc-300"><ShieldCheck size={18} aria-hidden="true" /><span className="min-w-0 break-all">{recovery.email}</span></p>
        <p className="mt-5 text-sm leading-7 text-zinc-300">{t('devices.recoveryIntro')}</p>
        <ul className="my-5 divide-y divide-white/[0.08] rounded-xl border border-white/[0.08] px-4">
          {recovery.devices.map((device, index) => <li key={index} className="flex min-h-14 items-center gap-3 py-3 text-sm text-zinc-300">
            <Laptop size={18} aria-hidden="true" className="shrink-0 text-zinc-400" /><span className="min-w-0 flex-1">{device.name}</span>
            {device.isPrimary && <span className="text-xs text-zinc-400">{t('devices.primary')}</span>}
          </li>)}
        </ul>
        <p className="text-sm leading-7 text-zinc-400">{t('devices.recoveryWarning')}</p>
        <button type="button" disabled={busy} aria-busy={busy} onClick={() => void confirm()} className="app-button app-button-primary mt-6 w-full">{t(busy ? 'devices.recovering' : 'devices.recoveryConfirm')}</button>
      </>}
      {expired && <div className="mt-6"><GoogleSignInButton role="STUDENT" /></div>}
      {!loading && !recovery && !expired && <button type="button" className="app-button app-button-secondary mt-5 w-full" onClick={() => { setLoading(true); setError(''); setRetry(value => value + 1); }}>{t('Retry')}</button>}
      <button type="button" disabled={busy} onClick={() => void cancel()} className="app-button app-button-secondary mt-3 w-full">{t('Cancel')}</button>
    </section>
  </main>;
}
