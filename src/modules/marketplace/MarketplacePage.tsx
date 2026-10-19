import { Store } from 'lucide-react';
import { t } from '@/i18n';

export default function MarketplacePage() {
  return <div className="h-full overflow-y-auto bg-[var(--theme-canvas)]">
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-8 sm:py-9 lg:px-10">
      <header className="border-b border-white/[0.07] pb-6">
        <h1 className="text-[28px] font-semibold tracking-tight text-zinc-100 sm:text-3xl">{t('Marketplace')}</h1>
        <p className="mt-2 text-sm leading-6 text-zinc-400">{t('marketplace.description')}</p>
      </header>
      <section aria-label={t('Marketplace')} className="mt-7 flex min-h-72 flex-col items-center justify-center gap-4 rounded-2xl border border-white/[0.08] bg-white/[0.02] p-6 text-center">
        <Store aria-hidden="true" size={28} strokeWidth={1.5} className="text-zinc-500" />
        <p className="max-w-sm text-sm leading-6 text-zinc-400">{t('marketplace.placeholder')}</p>
      </section>
    </div>
  </div>;
}
