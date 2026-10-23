import { useState } from 'react';
import { ArrowRight, BookOpenText, UsersRound } from 'lucide-react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { t } from '@/i18n';
import { courseDestination, useLearningResource, type CoursePage } from '@/modules/courses/api';
import { CourseCard, Pagination, ResourceStatus } from '@/modules/courses/CourseUI';
import { buttonClass, secondaryClass } from '@/modules/courses/courseStyles';

export default function WorkspaceHome() {
  const [search] = useSearchParams();
  const legacyCourse = search.get('course');
  const legacyLesson = search.get('lesson');
  const [page, setPage] = useState(1);
  const resource = useLearningResource<CoursePage>(`/learning/courses/?page=${page}`);
  if (
    legacyCourse &&
    /^[1-9]\d{0,17}$/.test(legacyCourse) &&
    legacyLesson &&
    /^[1-9]\d{0,17}$/.test(legacyLesson)
  )
    return <Navigate to={courseDestination(legacyCourse, legacyLesson)} replace />;
  return (
    <div className="h-full overflow-y-auto bg-[var(--theme-canvas)]">
      <div className="mx-auto max-w-6xl px-4 py-4 sm:px-8 sm:py-8 lg:px-10">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.07] pb-4 sm:pb-6">
          <div>
            <h1 className="app-page-title font-semibold tracking-tight">{t('Workspace')}</h1>
            <p className="mt-2 text-sm text-zinc-400">{t('course.workspaceIntro')}</p>
          </div>
          <Link to="/app/marketplace" className={secondaryClass}>
            {t('Marketplace')}
            <ArrowRight size={16} />
          </Link>
        </header>
        <section id="workspace-courses" aria-labelledby="workspace-courses-title" className="mt-7">
          <h2 id="workspace-courses-title" className="mb-4 text-lg font-medium">
            {t('My Courses')}
          </h2>
          <ResourceStatus {...resource} />
          {resource.data && (
            <>
              {resource.data.items.length ? (
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {resource.data.items.map((course) => (
                    <CourseCard key={course.id} course={course} progress>
                      <Link to={courseDestination(course.id)} className={`${buttonClass} w-full`}>
                        {t('course.continue')}
                        <ArrowRight size={16} />
                      </Link>
                    </CourseCard>
                  ))}
                </div>
              ) : (
                <div className="rounded-2xl border border-dashed border-white/10 p-5 sm:p-8 text-center">
                  <p className="text-sm leading-6 text-zinc-400">{t('course.noEnrolled')}</p>
                  <Link to="/app/marketplace" className={`${buttonClass} mt-4`}>
                    {t('course.explore')}
                  </Link>
                </div>
              )}
              <Pagination page={page} nextPage={resource.data.nextPage} onPage={setPage} />
            </>
          )}
        </section>
        <div className="mt-9 grid gap-3 sm:grid-cols-2">
          {[
            { title: t('My Classes'), icon: UsersRound },
            { title: t('My Books'), icon: BookOpenText },
          ].map(({ title, icon: Icon }) => (
            <section
              key={title}
              className="flex items-center gap-4 rounded-2xl border border-white/[0.06] p-5"
            >
              <Icon size={21} className="shrink-0 text-zinc-500" />
              <div>
                <h2 className="text-sm text-zinc-300">{title}</h2>
                <p className="mt-1 text-xs text-zinc-500">{t('workspace.future.status')}</p>
              </div>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
