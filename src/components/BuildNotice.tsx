import { ArrowLeft, Construction } from 'lucide-react';
import { Link } from 'react-router-dom';
import { t } from '@/i18n';
import { secondaryClass } from '@/modules/courses/courseStyles';

export default function BuildNotice() {
  return (
    <div className="flex h-full w-full items-center justify-center overflow-y-auto bg-[var(--theme-canvas)] px-4 py-10">
      <div role="status" className="w-full max-w-md rounded-2xl border border-white/10 bg-white/[0.03] p-6 text-center sm:p-8">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-500/25 bg-amber-500/10 text-amber-400">
          <Construction size={24} aria-hidden="true" />
        </span>
        <h1 className="mt-5 text-xl font-semibold tracking-tight text-zinc-100">{t('buildNotice.title')}</h1>
        <p className="mt-3 text-sm leading-6 text-zinc-400">{t('buildNotice.body')}</p>
        <Link to="/" className={`${secondaryClass} mt-6 justify-center`}>
          <ArrowLeft size={16} />
          {t('buildNotice.home')}
        </Link>
      </div>
    </div>
  );
}
