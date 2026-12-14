import type { ReactNode } from 'react';
import { BookOpen, ChevronLeft, ChevronRight } from 'lucide-react';
import { t } from '@/i18n';
import type { CourseSummary } from './api';
import { secondaryClass } from './courseStyles';

export function ResourceStatus({
  loading,
  error,
  retry,
  errorMessage,
}: {
  loading: boolean;
  error: boolean;
  retry: () => void;
  errorMessage?: string;
}) {
  if (loading)
    return (
      <p role="status" className="py-12 text-center text-sm text-zinc-400">
        {t('learning.loading')}
      </p>
    );
  if (error)
    return (
      <div role="status" className="rounded-2xl border border-white/10 p-6 text-center">
        <p className="text-sm text-zinc-400">{errorMessage || t('learning.error')}</p>
        <button type="button" onClick={retry} className={`${secondaryClass} mt-4`}>
          {t('Retry')}
        </button>
      </div>
    );
  return null;
}

export function CourseCard({
  course,
  children,
  progress = false,
}: {
  course: CourseSummary;
  children: ReactNode;
  progress?: boolean;
}) {
  const percent = course.lessonCount
    ? Math.min(100, Math.round((course.completedLessons / course.lessonCount) * 100))
    : 0;
  return (
    <article className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-white/[0.08] bg-white/[0.025]">
      {course.coverUrl ? (
        <img
          src={course.coverUrl}
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          className="aspect-[16/8] w-full object-cover"
        />
      ) : (
        <div
          aria-hidden="true"
          className="flex aspect-[16/8] items-center justify-center bg-accent-muted text-accent-soft"
        >
          <BookOpen size={34} strokeWidth={1.3} />
        </div>
      )}
      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-center justify-between gap-3 text-xs">
          <span className="truncate text-zinc-400">{course.teacher.name || course.teacher.nickname}</span>
          <span className="rounded-full bg-accent-muted px-2.5 py-1 text-accent-soft">
            {t('course.free')}
          </span>
        </div>
        <h2 className="mt-3 break-words text-lg font-medium tracking-tight text-zinc-100">{course.title}</h2>
        <p className="course-description mt-2 line-clamp-2 text-sm leading-6 text-zinc-400">
          {course.summary}
        </p>
        <p className="mt-3 text-xs text-zinc-400">{t('course.lessonCount', { count: course.lessonCount })}</p>
        {progress && (
          <div className="mt-4">
            <div className="mb-2 flex justify-between text-xs text-zinc-400">
              <span>{t('course.progress')}</span>
              <span>{percent}%</span>
            </div>
            <progress
              aria-label={t('course.progress')}
              value={percent}
              max={100}
              className="learning-progress h-1 w-full"
            />
          </div>
        )}
        <div className="mt-auto flex flex-wrap gap-2 pt-5">{children}</div>
      </div>
    </article>
  );
}

export function Pagination({
  page,
  nextPage,
  onPage,
}: {
  page: number;
  nextPage: number | null;
  onPage: (page: number) => void;
}) {
  if (page === 1 && !nextPage) return null;
  return (
    <nav aria-label={t('course.pagination')} className="mt-6 flex items-center justify-center gap-4">
      <button
        type="button"
        disabled={page === 1}
        className={secondaryClass}
        onClick={() => onPage(page - 1)}
        aria-label={t('course.previous')}
      >
        <ChevronLeft size={18} />
      </button>
      <span className="text-sm text-zinc-400">{page}</span>
      <button
        type="button"
        disabled={!nextPage}
        className={secondaryClass}
        onClick={() => nextPage && onPage(nextPage)}
        aria-label={t('course.next')}
      >
        <ChevronRight size={18} />
      </button>
    </nav>
  );
}
