import { t } from '@/i18n';
import { ArrowRight, BookOpenCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuthStore } from '@/store/useAuthStore';
import { useLearningResource, type CoursePage } from '@/modules/courses/api';
import { ResourceStatus } from '@/modules/courses/CourseUI';
import { buttonClass, secondaryClass } from '@/modules/courses/courseStyles';

export default function TeacherDashboard() {
  const user = useAuthStore((state) => state.user);
  const resource = useLearningResource<CoursePage>('/teacher/courses/');
  return (
    <div className="classic-page h-full overflow-y-auto bg-[var(--theme-canvas)] px-4 py-4 sm:px-8 sm:py-8 lg:px-12">
      <div className="mx-auto max-w-5xl">
        <p className="text-xs text-accent-soft">{t('Teacher workspace')}</p>
        <h1 className="app-page-title mt-3 font-semibold tracking-tight">
          {t('teacherGreeting', { name: user?.name ?? t('Teacher') })}
        </h1>
        <p className="mt-3 text-sm leading-6 text-zinc-400">{t('course.teacherIntro')}</p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link to="/teacher/courses" className={buttonClass}>
            <BookOpenCheck size={17} />
            {t('course.teacherCourses')}
          </Link>
          <Link to="/marketplace" className={secondaryClass}>
            {t('Marketplace')}
            <ArrowRight size={16} />
          </Link>
        </div>
        <section className="mt-6 sm:mt-10">
          <h2 className="mb-4 text-base font-medium">{t('course.teacherCourses')}</h2>
          <ResourceStatus {...resource} />
          {resource.data && (
            <div className="space-y-3">
              {resource.data.items.slice(0, 4).map((course) => (
                <Link
                  key={course.id}
                  to={`/teacher/courses/${course.id}`}
                  className="flex items-center justify-between gap-4 rounded-2xl border border-white/[0.08] bg-white/[0.025] p-5"
                >
                  <div className="min-w-0">
                    <h3 className="break-words text-base font-medium">{course.title}</h3>
                    <p className="mt-2 text-xs text-zinc-500">
                      {t(
                        course.status === 'PUBLISHED'
                          ? 'course.published'
                          : course.status === 'ARCHIVED'
                            ? 'course.archived'
                            : 'course.draft',
                      )}{' '}
                      · {t('course.lessonCount', { count: course.lessonCount })}
                    </p>
                  </div>
                  <ArrowRight size={18} className="shrink-0 text-zinc-500" />
                </Link>
              ))}
              {!resource.data.items.length && (
                <p className="rounded-2xl border border-dashed border-white/10 p-8 text-sm text-zinc-400">
                  {t('course.noTeacherCourses')}
                </p>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
