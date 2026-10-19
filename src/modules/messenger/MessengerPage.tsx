import { ArrowLeft, MessageCircle } from 'lucide-react';
import { Link } from 'react-router-dom';
import { t } from '@/i18n';
import { useAuthStore } from '@/store/useAuthStore';

export default function MessengerPage() {
  const home = useAuthStore(state => state.user?.role === 'TEACHER' ? '/teacher' : '/app/workspace');

  return <div className="h-full overflow-y-auto scrollbar-thin bg-[var(--theme-canvas)]">
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-8 sm:py-9 lg:px-10">
      <header className="border-b border-white/[0.07] pb-6 sm:pb-7">
        <h1 className="text-[28px] font-semibold tracking-tight text-zinc-100 sm:text-3xl">{t('Messenger')}</h1>
        <p className="mt-2 text-sm leading-6 text-zinc-400">{t('messenger.description')}</p>
      </header>
      <section aria-labelledby="messenger-status" className="mt-7 flex min-h-72 flex-col items-center justify-center rounded-2xl border border-white/[0.08] bg-white/[0.02] px-5 py-12 text-center sm:min-h-80">
        <span aria-hidden="true" className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/[0.04] text-zinc-400"><MessageCircle size={24} strokeWidth={1.5} /></span>
        <h2 id="messenger-status" className="mt-5 text-lg font-medium text-zinc-200">{t('messenger.status')}</h2>
        <p className="mt-2 max-w-sm text-sm leading-6 text-zinc-400">{t('messenger.placeholder')}</p>
        <Link to={home} className="motion-press mt-6 inline-flex items-center gap-2 rounded-xl px-4 py-3 text-sm text-accent-soft transition-colors hover:bg-accent-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-soft"><ArrowLeft aria-hidden="true" size={16} />{t('Back to workspace')}</Link>
      </section>
    </div>
  </div>;
}
