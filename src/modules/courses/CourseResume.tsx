import { ArrowUpRight, Play } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { t } from '@/i18n';
import { useLearningResource, type WorkspaceLesson } from './api';

export default function CourseResume() {
  const [search] = useSearchParams();
  const course = search.get('course');
  const lesson = search.get('lesson');
  const requested = course !== null || lesson !== null;
  const valid = !!course && !!lesson && /^[1-9]\d{0,17}$/.test(course) && /^[1-9]\d{0,17}$/.test(lesson);
  const { data, loading, error, retry } = useLearningResource<WorkspaceLesson>(valid ? `/learning/courses/${course}/lessons/${lesson}/` : null);
  if (!requested) return null;
  let video: string | null = null;
  try { const url = new URL(data?.videoUrl ?? ''); if (url.protocol === 'https:') video = url.href; } catch { /* Invalid external links stay unavailable. */ }
  const position = Math.max(0, Math.floor(data?.positionSeconds ?? 0));
  const time = `${Math.floor(position / 60)}:${String(position % 60).padStart(2, '0')}`;

  return <section aria-labelledby="workspace-current-lesson" className="mt-7 rounded-2xl border border-accent bg-accent-muted p-5 sm:p-6">
    <h2 id="workspace-current-lesson" className="flex items-center gap-2 text-sm font-medium text-accent-soft"><Play aria-hidden="true" size={16} />{t('Continue Learning')}</h2>
    {!valid ? <p className="mt-3 text-sm text-zinc-400">{t('learning.unavailable')}</p>
      : loading ? <p role="status" className="mt-3 text-sm text-zinc-400">{t('learning.loading')}</p>
      : error ? <div className="mt-3 flex flex-wrap items-center gap-3"><p role="status" className="text-sm text-zinc-400">{t('learning.unavailable')}</p><button type="button" onClick={retry} className="rounded-lg px-3 py-2 text-sm text-accent-soft focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-soft">{t('Retry')}</button></div>
      : data && <><h3 className="mt-4 break-words text-lg font-medium text-zinc-100">{data.title}</h3><p className="mt-1 break-words text-sm text-zinc-300">{data.lessonTitle}</p><p className="mt-3 text-xs text-zinc-400">{t('learning.position', { time })}</p>
        {video && <a href={video} target="_blank" rel="noopener noreferrer" className="mt-5 inline-flex items-center gap-2 rounded-xl bg-accent px-4 py-3 text-sm font-medium text-accent-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-soft">{t('Open lesson')}<ArrowUpRight aria-hidden="true" size={16} /></a>}
      </>}
  </section>;
}
