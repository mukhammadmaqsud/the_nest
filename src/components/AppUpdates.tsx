import { useEffect, useState } from 'react';
import { Download, RefreshCw, X } from 'lucide-react';
import { t, type TranslationKey } from '@/i18n';
import { watchAppUpdates, type AppUpdateError } from '@/lib/appUpdates';
import { appUpdates, useAppUpdates } from '@/store/useAppUpdates';

const errors: Record<AppUpdateError, TranslationKey> = { check: 'appUpdate.checkError', save: 'appUpdate.saveError', unsaved: 'appUpdate.unsaved' };

export default function AppUpdateNotice() {
  const state = useAppUpdates();
  const [dismissed, setDismissed] = useState<string | null>(null);
  useEffect(() => { if (import.meta.env.PROD) return watchAppUpdates(appUpdates.check); }, []);
  if (!state.availableVersion || state.availableVersion === dismissed) return null;
  return <aside aria-label={t('appUpdate.available')} role="status" className="fixed inset-x-3 top-[calc(0.75rem+env(safe-area-inset-top))] z-[80] mx-auto max-w-lg rounded-2xl border border-white/15 bg-[#1b1b20] p-4 text-zinc-100 shadow-2xl">
    <div className="flex items-start gap-3"><Download size={20} className="mt-0.5 shrink-0 text-accent-soft" /><div className="min-w-0 flex-1"><p className="text-sm font-medium">{t('appUpdate.available')}</p><p className="mt-1 text-xs leading-5 text-zinc-400">{t('appUpdate.noticeHint')}</p></div><button type="button" disabled={state.reloading} onClick={() => setDismissed(state.availableVersion)} aria-label={t('appUpdate.later')} className="-m-1 flex min-h-11 min-w-11 items-center justify-center rounded-xl text-zinc-400 hover:bg-white/5"><X size={18} /></button></div>
    {state.error && <p role="alert" className="mt-3 text-xs leading-5 text-rose-300">{t(errors[state.error])}</p>}
    <div className="mt-3 flex flex-wrap gap-2"><button type="button" disabled={state.reloading || state.checking} onClick={() => { void appUpdates.refresh(); }} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-accent px-4 text-xs font-medium text-accent-foreground disabled:opacity-50"><RefreshCw size={15} className={state.reloading ? 'motion-safe:animate-spin' : ''} />{t(state.reloading ? 'appUpdate.reloading' : 'appUpdate.apply')}</button><button type="button" disabled={state.reloading} onClick={() => setDismissed(state.availableVersion)} className="min-h-11 rounded-xl px-4 text-xs text-zinc-400 hover:bg-white/5">{t('appUpdate.later')}</button></div>
  </aside>;
}

export function AppRefreshButton() {
  const state = useAppUpdates();
  return <><button type="button" disabled={state.reloading || state.checking} onClick={() => { void appUpdates.refresh(); }}><RefreshCw size={20} className={state.reloading ? 'motion-safe:animate-spin' : ''} /><span>{t(state.reloading ? 'appUpdate.reloading' : 'appUpdate.title')}</span></button>{state.error && <p role="alert" className="px-4 text-xs leading-5 text-rose-300">{t(errors[state.error])}</p>}</>;
}

export function AppUpdateSettings() {
  const state = useAppUpdates();
  const busy = state.checking || state.reloading;
  return <section aria-label={t('appUpdate.title')} className="rounded-2xl border border-white/10 bg-white/[0.025] p-5 sm:p-6">
    <h2 className="flex items-center gap-2 text-lg font-medium text-zinc-100"><RefreshCw size={19} className="text-accent-soft" />{t('appUpdate.title')}</h2>
    <p className="mt-2 text-sm leading-6 text-zinc-400">{t('appUpdate.settingsHint')}</p>
    <p role={state.error ? 'alert' : 'status'} className={`mt-3 text-xs leading-5 ${state.error ? 'text-rose-300' : 'text-zinc-400'}`}>{t(state.error ? errors[state.error] : state.reloading ? 'appUpdate.reloading' : state.checking ? 'appUpdate.checking' : state.availableVersion ? 'appUpdate.available' : state.checked ? 'appUpdate.current' : 'appUpdate.automatic')}</p>
    <div className="mt-4 flex flex-wrap gap-2"><button type="button" disabled={busy} onClick={() => { void appUpdates.check(); }} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/10 px-4 text-xs text-zinc-200 hover:bg-white/5 disabled:opacity-50"><RefreshCw size={15} className={state.checking ? 'motion-safe:animate-spin' : ''} />{t('appUpdate.check')}</button><button type="button" disabled={busy} onClick={() => { void appUpdates.refresh(); }} className="min-h-11 rounded-xl bg-accent px-4 text-xs font-medium text-accent-foreground disabled:opacity-50">{t(state.reloading ? 'appUpdate.reloading' : state.availableVersion ? 'appUpdate.apply' : 'appUpdate.reload')}</button></div>
  </section>;
}
