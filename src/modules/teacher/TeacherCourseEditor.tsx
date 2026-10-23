import { useState, type FormEvent } from 'react';
import { ArrowLeft, Check, Eye, Pencil, Plus } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { t } from '@/i18n';
import { api } from '@/lib/api';
import {
  courseDestination,
  useLearningResource,
  type CourseDetail,
  type CourseSection,
  type LessonSummary,
} from '@/modules/courses/api';
import { ResourceStatus } from '@/modules/courses/CourseUI';
import { buttonClass, courseError, fieldClass, secondaryClass } from '@/modules/courses/courseStyles';
import { useBackLayer } from '@/lib/useBackLayer';

type Mutate = (path: string, method: 'POST' | 'PATCH', data: Record<string, unknown>) => Promise<boolean>;

function LessonForm({
  lesson,
  busy,
  onSave,
  onCancel,
}: {
  lesson?: LessonSummary;
  busy: boolean;
  onSave: (data: Record<string, unknown>) => Promise<boolean>;
  onCancel: () => void;
}) {
  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const ok = await onSave({
      title: form.get('title'),
      description: form.get('description'),
      videoUrl: form.get('videoUrl'),
      status: form.get('published') ? 'PUBLISHED' : 'DRAFT',
    });
    if (ok) onCancel();
  };
  return (
    <form
      onSubmit={(event) => void save(event)}
      className="mt-4 space-y-4 rounded-xl border border-accent bg-white/[0.02] p-4"
    >
      <label className="block text-sm text-zinc-300">
        {t('course.lessonTitle')}
        <input
          autoFocus
          name="title"
          required
          maxLength={200}
          defaultValue={lesson?.title}
          className={`${fieldClass} mt-2`}
        />
      </label>
      <label className="block text-sm text-zinc-300">
        {t('course.videoUrl')}
        <input
          name="videoUrl"
          type="url"
          pattern="https://.*"
          maxLength={2048}
          defaultValue={lesson?.videoUrl}
          placeholder="https://www.youtube.com/watch?v=…"
          className={`${fieldClass} mt-2`}
        />
        <span className="mt-2 block text-xs leading-5 text-zinc-500">{t('course.videoHint')}</span>
      </label>
      <label className="block text-sm text-zinc-300">
        {t('course.lessonDescription')}
        <textarea
          name="description"
          maxLength={10000}
          rows={3}
          defaultValue={lesson?.description}
          className={`${fieldClass} mt-2`}
        />
      </label>
      <label className="flex min-h-11 items-center gap-3 text-sm text-zinc-300">
        <input
          type="checkbox"
          name="published"
          defaultChecked={lesson ? lesson.status === 'PUBLISHED' : true}
          className="h-4 w-4 accent-[var(--accent)]"
        />
        {t('course.lessonVisible')}
      </label>
      <div className="flex flex-wrap gap-2">
        <button disabled={busy} className={buttonClass}>
          {busy ? t('course.saving') : t('course.save')}
        </button>
        <button type="button" className={secondaryClass} disabled={busy} onClick={onCancel}>
          {t('course.cancel')}
        </button>
      </div>
    </form>
  );
}

function SectionEditor({
  courseId,
  section,
  busy,
  mutate,
}: {
  courseId: string;
  section: CourseSection;
  busy: boolean;
  mutate: Mutate;
}) {
  const [editing, setEditing] = useState<string | null>(null);
  const [renaming, setRenaming] = useState(false);
  useBackLayer(renaming, () => busy ? false : setRenaming(false), 30);
  useBackLayer(editing !== null, () => busy ? false : setEditing(null), 40);
  const base = `/teacher/courses/${courseId}/sections/${section.id}/`;
  const rename = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const title = new FormData(event.currentTarget).get('title');
    if (await mutate(base, 'PATCH', { title })) setRenaming(false);
  };
  return (
    <section className="rounded-2xl border border-white/[0.08] bg-white/[0.02] p-4 sm:p-5">
      <div className="flex items-center justify-between gap-3">
        <h3 className="min-w-0 break-words text-base font-medium">
          <span className="mr-2 text-zinc-500">{section.position}.</span>
          {section.title}
        </h3>
        <button
          type="button"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-zinc-400 hover:bg-white/5"
          onClick={() => setRenaming((value) => !value)}
          aria-label={t('course.renameSection')}
        >
          <Pencil size={16} />
        </button>
      </div>
      {renaming && (
        <form onSubmit={(event) => void rename(event)} className="my-3 flex gap-2">
          <input
            aria-label={t('course.sectionTitle')}
            name="title"
            required
            maxLength={200}
            defaultValue={section.title}
            className={fieldClass}
          />
          <button className={secondaryClass} disabled={busy} aria-label={t('course.save')}>
            <Check size={18} />
          </button>
        </form>
      )}
      <ol className="mt-2 divide-y divide-white/[0.06]">
        {section.lessons.map((lesson) => (
          <li key={lesson.id} className="py-2">
            <div className="flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <p className="break-words text-sm text-zinc-200">{lesson.title}</p>
                <p className="mt-1 text-xs text-zinc-500">
                  {t(lesson.status === 'PUBLISHED' ? 'course.published' : 'course.draft')}
                </p>
              </div>
              <Link
                to={courseDestination(courseId, lesson.id, true)}
                className="flex h-11 w-11 items-center justify-center rounded-xl text-zinc-400 hover:bg-white/5"
                aria-label={`${t('course.preview')}: ${lesson.title}`}
              >
                <Eye size={17} />
              </Link>
              <button
                type="button"
                className="flex h-11 w-11 items-center justify-center rounded-xl text-zinc-400 hover:bg-white/5"
                onClick={() => setEditing(editing === lesson.id ? null : lesson.id)}
                aria-label={`${t('course.editLesson')}: ${lesson.title}`}
              >
                <Pencil size={16} />
              </button>
            </div>
            {editing === lesson.id && (
              <LessonForm
                lesson={lesson}
                busy={busy}
                onSave={(data) => mutate(`${base}lessons/${lesson.id}/`, 'PATCH', data)}
                onCancel={() => setEditing(null)}
              />
            )}
          </li>
        ))}
      </ol>
      {editing === 'new' ? (
        <LessonForm
          busy={busy}
          onSave={(data) => mutate(`${base}lessons/`, 'POST', data)}
          onCancel={() => setEditing(null)}
        />
      ) : (
        <button
          type="button"
          disabled={busy}
          onClick={() => setEditing('new')}
          className={`${secondaryClass} mt-3`}
        >
          <Plus size={16} />
          {t('course.addLesson')}
        </button>
      )}
    </section>
  );
}

export default function TeacherCourseEditor() {
  const { courseId = '' } = useParams();
  const resource = useLearningResource<CourseDetail>(`/teacher/courses/${courseId}/`, false);
  const [updated, setUpdated] = useState<CourseDetail | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const course = updated ?? resource.data;
  const mutate: Mutate = async (path, method, data) => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      setUpdated(await api<CourseDetail>(path, { method, body: JSON.stringify(data) }));
      setNotice(t('course.saved'));
      return true;
    } catch (error) {
      setError(courseError(error));
      return false;
    } finally {
      setBusy(false);
    }
  };
  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void mutate(`/teacher/courses/${courseId}/`, 'PATCH', {
      title: form.get('title'),
      summary: form.get('summary'),
      description: form.get('description'),
      coverUrl: form.get('coverUrl'),
    });
  };
  const addSection = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const title = new FormData(form).get('title');
    if (await mutate(`/teacher/courses/${courseId}/sections/`, 'POST', { title })) form.reset();
  };
  return (
    <div className="h-full overflow-y-auto bg-[var(--theme-canvas)]">
      <div className="mx-auto max-w-5xl px-4 py-4 sm:px-8 sm:py-8">
        <Link
          to="/teacher/courses"
          className="mb-5 inline-flex min-h-11 items-center gap-2 text-sm text-zinc-400"
        >
          <ArrowLeft size={17} />
          {t('course.teacherCourses')}
        </Link>
        <ResourceStatus {...resource} />
        {course && (
          <>
            <header className="flex flex-wrap items-start justify-between gap-4 border-b border-white/[0.07] pb-4 sm:pb-6">
              <div className="min-w-0">
                <p className="mb-2 text-xs text-accent-soft">
                  {t(
                    course.status === 'PUBLISHED'
                      ? 'course.published'
                      : course.status === 'ARCHIVED'
                        ? 'course.archived'
                        : 'course.draft',
                  )}{' '}
                  · {t('course.freeBeta')}
                </p>
                <h1 className="app-page-title break-words font-semibold tracking-tight">
                  {course.title}
                </h1>
              </div>
              <button
                type="button"
                disabled={busy}
                className={course.status === 'PUBLISHED' ? secondaryClass : buttonClass}
                onClick={() =>
                  void mutate(`/teacher/courses/${courseId}/publication/`, 'POST', {
                    published: course.status !== 'PUBLISHED',
                  })
                }
              >
                {t(course.status === 'PUBLISHED' ? 'course.unpublish' : 'course.publish')}
              </button>
            </header>
            <div aria-live="polite" className="sticky top-0 z-10 mt-3">
              {error ? (
                <p
                  role="alert"
                  className="rounded-xl border border-red-400/20 bg-[#251316] px-4 py-3 text-sm text-red-200"
                >
                  {error}
                </p>
              ) : notice ? (
                <p className="rounded-xl border border-white/10 bg-[#161619] px-4 py-3 text-sm text-accent-soft">
                  {notice}
                </p>
              ) : null}
            </div>
            <div className="mt-5 grid items-start gap-6 lg:grid-cols-[1fr_1.2fr]">
              <form onSubmit={save} className="space-y-4 rounded-2xl border border-white/[0.08] p-5">
                <h2 className="text-base font-medium">{t('course.details')}</h2>
                <label className="block text-sm text-zinc-300">
                  {t('course.title')}
                  <input
                    name="title"
                    required
                    maxLength={200}
                    defaultValue={course.title}
                    className={`${fieldClass} mt-2`}
                  />
                </label>
                <label className="block text-sm text-zinc-300">
                  {t('course.summary')}
                  <textarea
                    name="summary"
                    maxLength={500}
                    defaultValue={course.summary}
                    rows={3}
                    className={`${fieldClass} mt-2`}
                  />
                </label>
                <label className="block text-sm text-zinc-300">
                  {t('course.description')}
                  <textarea
                    name="description"
                    maxLength={20000}
                    defaultValue={course.description}
                    rows={6}
                    className={`${fieldClass} mt-2`}
                  />
                </label>
                <label className="block text-sm text-zinc-300">
                  {t('course.coverUrl')}
                  <input
                    name="coverUrl"
                    type="url"
                    pattern="https://.*"
                    maxLength={2048}
                    defaultValue={course.coverUrl}
                    className={`${fieldClass} mt-2`}
                  />
                </label>
                <button disabled={busy} className={buttonClass}>
                  {busy ? t('course.saving') : t('course.save')}
                </button>
              </form>
              <div className="min-w-0 space-y-4">
                <h2 className="text-base font-medium">{t('course.curriculum')}</h2>
                {course.sections.map((section) => (
                  <SectionEditor
                    key={section.id}
                    courseId={courseId}
                    section={section}
                    busy={busy}
                    mutate={mutate}
                  />
                ))}
                <form
                  onSubmit={(event) => void addSection(event)}
                  className="rounded-2xl border border-dashed border-white/15 p-4"
                >
                  <label className="block text-sm text-zinc-300">
                    {t('course.sectionTitle')}
                    <input
                      name="title"
                      required
                      maxLength={200}
                      placeholder={t('course.sectionExample')}
                      className={`${fieldClass} mt-2`}
                    />
                  </label>
                  <button disabled={busy} className={`${secondaryClass} mt-3`}>
                    <Plus size={16} />
                    {t('course.addSection')}
                  </button>
                </form>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
