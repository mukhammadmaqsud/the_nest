import { useEffect, useState } from 'react';
import { ArrowRight, GraduationCap } from 'lucide-react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import BuildNotice from '@/components/BuildNotice';
import { t } from '@/i18n';
import { useBuildNotice } from '@/lib/siteFlags';
import { courseDestination, useLearningResource, type CoursePage } from '@/modules/courses/api';
import { CourseCard, Pagination, ResourceStatus } from '@/modules/courses/CourseUI';
import { buttonClass, secondaryClass } from '@/modules/courses/courseStyles';
import { studentApi, type StudentGroup } from '@/services/studentApi';

export default function WorkspaceHome() {
  const [search] = useSearchParams();
  const legacyCourse = search.get('course');
  const legacyLesson = search.get('lesson');
  const [page, setPage] = useState(1);
  const resource = useLearningResource<CoursePage>(`/learning/courses/?page=${page}`);
  const [classes, setClasses] = useState<StudentGroup[] | null>(null);
  const [classesFailed, setClassesFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    studentApi.getGroups(controller.signal)
      .then(setClasses)
      .catch(() => {
        if (!controller.signal.aborted) setClassesFailed(true);
      });
    return () => controller.abort();
  }, []);
  const buildNotice = useBuildNotice();
  if (
    legacyCourse &&
    /^[1-9]\d{0,17}$/.test(legacyCourse) &&
    legacyLesson &&
    /^[1-9]\d{0,17}$/.test(legacyLesson)
  )
    return <Navigate to={courseDestination(legacyCourse, legacyLesson)} replace />;
  if (buildNotice) return <BuildNotice />;
  return (
    <div className="h-full overflow-y-auto bg-[var(--theme-canvas)]">
      <div className="app-page">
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
                <div className="rounded-2xl border border-white/[0.08] bg-[var(--ui-surface)] p-5 sm:p-6">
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

        <section id="workspace-classes" aria-labelledby="workspace-classes-title" className="mt-10">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 id="workspace-classes-title" className="text-lg font-medium">
              {t('class.myClasses')}
            </h2>
            <Link to="/app/marketplace?tab=classes" className={secondaryClass}>
              {t('class.findClass')}
              <ArrowRight size={16} />
            </Link>
          </div>
          {classes === null && !classesFailed && (
            <p className="py-8 text-center text-sm text-zinc-500">{t('groups.loading')}</p>
          )}
          {classesFailed && (
            <p className="rounded-2xl border border-red-500/20 bg-red-500/[0.06] px-5 py-6 text-center text-sm text-zinc-300">
              {t('groups.loadError')}
            </p>
          )}
          {classes !== null && classes.length === 0 && (
            <div className="rounded-2xl border border-dashed border-white/[0.1] bg-white/[0.02] p-5 sm:p-6">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-500/20 bg-emerald-500/10 text-emerald-400">
                  <GraduationCap size={19} />
                </span>
                <div>
                  <p className="text-sm font-medium text-zinc-200">{t('class.noneTitle')}</p>
                  <p className="mt-0.5 text-xs text-zinc-500">{t('class.noneHint')}</p>
                </div>
              </div>
              <Link to="/app/marketplace?tab=classes" className={`${buttonClass} mt-4`}>
                {t('class.browseClasses')}
              </Link>
            </div>
          )}
          {classes !== null && classes.length > 0 && (
            <div className="grid gap-3 sm:grid-cols-2">
              {classes.map((classroom) => (
                <Link
                  key={classroom.group_id}
                  to={`/app/groups/${classroom.group_id}`}
                  className="group flex items-start gap-3.5 rounded-2xl border border-white/[0.08] bg-white/[0.025] p-4 transition hover:border-emerald-500/25 hover:bg-white/[0.04]"
                >
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-emerald-500/20 bg-emerald-500/10 text-emerald-400">
                    <GraduationCap size={20} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-semibold text-zinc-100 group-hover:text-emerald-300">
                        {classroom.name}
                      </span>
                      <ArrowRight size={14} className="shrink-0 text-zinc-600 transition group-hover:text-emerald-400" />
                    </span>
                    <span className="mt-0.5 block truncate text-[11px] text-zinc-500">
                      {t('groups.teacherLabel')}: {classroom.teacher_name}
                    </span>
                    <span className="mt-2 block text-[11px] text-zinc-500">
                      {t('groups.progressLine', { submitted: classroom.submitted_count, tasks: classroom.tasks_count })}
                    </span>
                  </span>
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
