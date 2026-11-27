import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { t } from '@/i18n';

export default function ConsentGate({ pending, onAccept }: { pending: string[]; onAccept: (keys: string[]) => Promise<void> }) {
  const navigate = useNavigate();
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  if (!pending.length) return null;
  const allChecked = pending.every((key) => checked[key]);
  const toggle = (key: string) => {
    setFailed(false);
    setChecked((value) => ({ ...value, [key]: !value[key] }));
  };
  const accept = async () => {
    if (busy || !allChecked) return;
    setBusy(true);
    setFailed(false);
    try {
      await onAccept(pending);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-4 sm:items-center">
      <div className="w-full max-w-lg rounded-2xl border border-white/10 bg-zinc-900 p-6">
        <div className="mb-4 flex items-center gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent-muted text-accent-soft">
            <ShieldCheck size={19} />
          </span>
          <h2 className="text-lg font-medium tracking-tight">{t('consent.title')}</h2>
        </div>
        <ul className="mb-5 space-y-3 text-sm leading-6 text-zinc-400">
          {pending.includes('TERMS_PRIVACY') && <li>{t('consent.termsNote')}</li>}
          {pending.includes('VIDEO_WATERMARK') && <li>{t('consent.watermarkNote')}</li>}
        </ul>
        <div className="space-y-2">
          {pending.map((key) => (
            <label key={key} className="flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border border-white/[0.07] bg-white/[0.03] px-4 py-3 text-sm">
              <input
                type="checkbox"
                checked={!!checked[key]}
                onChange={() => toggle(key)}
                className="mt-1 size-4 shrink-0 accent-[var(--theme-accent,#10b981)]"
              />
              <span className="break-words text-zinc-300">
                {t(key === 'VIDEO_WATERMARK' ? 'consent.watermarkCheck' : 'consent.termsCheck')}
              </span>
            </label>
          ))}
        </div>
        {failed && (
          <p role="alert" className="mt-3 text-sm text-red-400">{t('consent.submitFailed')}</p>
        )}
        <div className="mt-5 flex flex-wrap justify-end gap-3">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="min-h-11 rounded-xl border border-white/10 px-4 text-sm text-zinc-400 transition-colors hover:bg-white/5"
          >
            {t('consent.back')}
          </button>
          <button
            type="button"
            disabled={!allChecked || busy}
            onClick={accept}
            className="min-h-11 rounded-xl bg-accent px-5 text-sm font-medium text-white transition-opacity disabled:opacity-50"
          >
            {t('consent.continue')}
          </button>
        </div>
      </div>
    </div>
  );
}
