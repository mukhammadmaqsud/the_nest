import { useState, type FormEvent } from 'react';
import { ArrowRight, Plus } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { t } from '@/i18n';
import { api } from '@/lib/api';
import { useLearningResource, type CourseDetail, type CoursePage } from '@/modules/courses/api';
import { CourseCard, Pagination, ResourceStatus } from '@/modules/courses/CourseUI';
import { buttonClass, courseError, fieldClass, secondaryClass } from '@/modules/courses/courseStyles';
import { useBackLayer } from '@/lib/useBackLayer';

export default function TeacherCourses() {
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useBackLayer(creating, () => busy ? false : setCreating(false), 20);
  const resource = useLearningResource<CoursePage>(`/teacher/courses/?page=${page}`);
  const navigate = useNavigate();
  const create = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    try {
      const course = await api<CourseDetail>('/teacher/courses/', {
        method: 'POST',
        body: JSON.stringify({ title: form.get('title'), summary: form.get('summary') }),
      });
      navigate(`/teacher/courses/${course.id}`);
    } catch (error) {
      setError(courseError(error));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="h-full overflow-y-auto bg-[var(--theme-canvas)]">
      <div className="mx-auto max-w-6xl px-4 py-4 sm:px-8 sm:py-8 lg:px-10">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.07] pb-4 sm:pb-6">
          <div>
            <h1 className="app-page-title font-semibold tracking-tight">{t('course.teacherCourses')}</h1>
            <p className="mt-2 text-sm text-zinc-400">{t('course.teacherIntro')}</p>
          </div>
          <button
            type="button"
            className={buttonClass}
            onClick={() => setCreating((value) => !value)}
            aria-expanded={creating}
          >
            <Plus size={17} />
            {t('course.create')}
          </button>
        </header>
        {creating && (
          <form
            onSubmit={(event) => void create(event)}
            className="mt-6 space-y-4 rounded-2xl border border-white/10 p-5"
          >
            <label className="block text-sm text-zinc-300">
              {t('course.title')}
              <input autoFocus name="title" required maxLength={200} className={`${fieldClass} mt-2`} />
            </label>
            <label className="block text-sm text-zinc-300">
              {t('course.summary')}
              <textarea name="summary" maxLength={500} rows={2} className={`${fieldClass} mt-2`} />
            </label>
            <div className="flex gap-3">
              <button disabled={busy} className={buttonClass}>
                {busy ? t('course.saving') : t('course.create')}
              </button>
              <button type="button" className={secondaryClass} onClick={() => setCreating(false)}>
                {t('course.cancel')}
              </button>
            </div>
            {error && (
              <p role="alert" className="text-sm text-red-300">
                {error}
              </p>
            )}
          </form>
        )}
        <div className="mt-7">
          <ResourceStatus {...resource} />
          {resource.data && (
            <>
              {resource.data.items.length ? (
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {resource.data.items.map((course) => (
                    <CourseCard key={course.id} course={course}>
                      <span className="w-full text-xs text-zinc-400">
                        {t(
                          course.status === 'PUBLISHED'
                            ? 'course.published'
                            : course.status === 'ARCHIVED'
                              ? 'course.archived'
                              : 'course.draft',
                        )}
                      </span>
                      <Link to={`/teacher/courses/${course.id}`} className={`${secondaryClass} w-full`}>
                        {t('course.manage')}
                        <ArrowRight size={16} />
                      </Link>
                    </CourseCard>
                  ))}
                </div>
              ) : (
                <p className="rounded-2xl border border-dashed border-white/10 p-5 sm:p-8 text-center text-sm text-zinc-400">
                  {t('course.noTeacherCourses')}
                </p>
              )}
              <Pagination page={page} nextPage={resource.data.nextPage} onPage={setPage} />
            </>
          )}
        </div>
      </div>
    </div>
  );
}
