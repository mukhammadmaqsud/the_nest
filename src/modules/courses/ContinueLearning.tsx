import { ArrowRight, BookOpen, Play, UsersRound } from 'lucide-react';
import { Link } from 'react-router-dom';
import { t } from '@/i18n';
import { learningDestination, useLearningResource, type RecentLearningItem } from './api';

export default function ContinueLearning() {
  const { data, loading, error, retry } = useLearningResource<{ items: RecentLearningItem[] }>('/learning/recent/');
  return <section aria-labelledby="continue-learning">
    <div className="mb-3 flex items-center justify-between gap-3">
      <h2 id="continue-learning" className="text-sm font-medium text-zinc-200">{t('Continue Learning')}</h2>
      <Link to="/app/workspace" className="flex shrink-0 items-center gap-1 rounded-lg px-2 py-2 text-xs text-accent-soft focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-soft">{t('Workspace')}<ArrowRight aria-hidden="true" size={14} /></Link>
    </div>
    <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-white/[0.02]">
      {loading ? <p role="status" className="p-5 text-sm text-zinc-400">{t('learning.loading')}</p>
        : error ? <div className="flex flex-wrap items-center justify-between gap-3 p-5"><p role="status" className="text-sm text-zinc-400">{t('learning.error')}</p><button type="button" onClick={retry} className="rounded-lg px-3 py-2 text-sm text-accent-soft focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-soft">{t('Retry')}</button></div>
        : data?.items.length ? <div className="divide-y divide-white/[0.06]">{data.items.map(item => {
          const Icon = item.kind === 'class' ? UsersRound : BookOpen;
          return <Link key={`${item.kind}-${item.contentId}`} to={learningDestination(item)} className="group flex min-w-0 items-center gap-3 p-4 transition-colors hover:bg-accent-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-accent-soft sm:p-5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent-muted text-accent-soft"><Icon aria-hidden="true" size={19} strokeWidth={1.6} /></span>
            <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium text-zinc-200">{item.title}</span><span className="mt-1 block truncate text-xs text-zinc-400">{item.lessonTitle}</span></span>
            <Play aria-hidden="true" size={17} className="shrink-0 text-accent-soft" />
          </Link>;
        })}</div> : <div className="flex items-start gap-3 p-5"><BookOpen aria-hidden="true" size={20} className="mt-0.5 shrink-0 text-zinc-400" /><p className="max-w-lg text-sm leading-6 text-zinc-400">{t('learning.empty')}</p></div>}
    </div>
  </section>;
}
