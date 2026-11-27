import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Check, CheckCircle2, ChevronLeft, ChevronRight, Play } from 'lucide-react';
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import { t } from '@/i18n';
import { courseDestination, useLearningResource, type CourseDetail, type WorkspaceLesson } from './api';
import { ResourceStatus } from './CourseUI';
import { buttonClass, secondaryClass } from './courseStyles';
import CourseVideo from './CourseVideo';
import LessonQuestions from './LessonQuestions';
import useLessonProgress from './useLessonProgress';
import { useBackLayer } from '@/lib/useBackLayer';
import ConsentGate from '@/components/ConsentGate';
import { useConsents } from '@/lib/useConsents';

function LessonContent({
  lesson,
  next,
  autoplay,
  teacher,
  onComplete,
}: {
  lesson: WorkspaceLesson;
  next: string | null;
  autoplay: boolean;
  teacher: boolean;
  onComplete: (id: string) => void;
}) {
  const progress = useLessonProgress(lesson);
  const navigate = useNavigate();
  useEffect(() => {
    if (progress.completed) onComplete(lesson.lessonId);
  }, [progress.completed, lesson.lessonId, onComplete]);
  return (
    <div className="min-w-0">
      {lesson.preview && (
        <p className="mb-4 rounded-xl border border-accent bg-accent-muted px-4 py-3 text-sm text-accent-soft">
          {t('course.previewNote')}
        </p>
      )}
      <CourseVideo
        url={lesson.videoUrl}
        title={lesson.lessonTitle}
        start={progress.initialPosition}
        autoplay={autoplay}
        protect={!teacher}
        onSample={progress.sample}
        onEnded={() => {
          if (next && !lesson.preview) navigate(`${next}?autoplay=1`, { replace: true });
        }}
      />
      <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
        <h2 className="min-w-0 break-words text-xl font-medium tracking-tight sm:text-2xl">
          {lesson.lessonTitle}
        </h2>
        {!lesson.preview && (
          <span role="status" className="text-xs text-zinc-500">
            {t(
              progress.status === 'saved'
                ? 'course.progressSaved'
                : progress.status === 'saving'
                  ? 'course.saving'
                  : 'course.progressPending',
            )}
          </span>
        )}
      </div>
      {lesson.description && (
        <p className="course-description mt-4 whitespace-pre-wrap break-words text-sm leading-7 text-zinc-400">
          {lesson.description}
        </p>
      )}
      {!lesson.preview && (
        <div className="mt-5 flex flex-wrap gap-3">
          <button
            type="button"
            disabled={progress.completed}
            className={progress.completed ? secondaryClass : buttonClass}
            onClick={() => {
              const value = progress.snapshot();
              void progress.sample(value.positionSeconds, value.durationSeconds, true, true);
            }}
          >
            <Check size={16} />
            {t(progress.completed ? 'course.completed' : 'course.markComplete')}
          </button>
          {next && (
            <Link className={secondaryClass} to={next}>
              {t('course.nextLesson')}
              <ChevronRight size={16} />
            </Link>
          )}
        </div>
      )}
      <LessonQuestions path={`/learning/courses/${lesson.contentId}/lessons/${lesson.lessonId}/questions/`} />
    </div>
  );
}

function Curriculum({
  outline,
  completed,
  lessonId,
  teacher,
}: {
  outline: CourseDetail;
  completed: string[];
  lessonId?: string;
  teacher: boolean;
}) {
  return (
    <div className="space-y-5">
      {outline.sections.map((section) => (
        <section key={section.id}>
          <h3 className="mb-2 break-words text-xs font-medium text-zinc-400">{section.title}</h3>
          <ol className="space-y-1">
            {section.lessons.map((item) => (
              <li key={item.id}>
                <Link
                  to={courseDestination(outline.id, item.id, teacher)}
                  aria-current={item.id === lessonId ? 'page' : undefined}
                  className={`flex min-h-12 items-center gap-3 rounded-xl px-3 py-3 text-sm transition-colors ${item.id === lessonId ? 'bg-accent-muted text-accent-soft' : 'text-zinc-400 hover:bg-white/5'}`}
                >
                  {item.completed || completed.includes(item.id) ? (
                    <CheckCircle2 size={17} className="shrink-0 text-accent-soft" />
                  ) : (
                    <Play size={15} className="shrink-0" />
                  )}
                  <span className="min-w-0 break-words">{item.title}</span>
                </Link>
              </li>
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
}

export default function CourseViewer() {
  const { courseId = '', lessonId } = useParams();
  const location = useLocation();
  const teacher = location.pathname.startsWith('/teacher');
  const outline = useLearningResource<CourseDetail>(`/learning/courses/${courseId}/`, false);
  const lesson = useLearningResource<WorkspaceLesson>(
    lessonId ? `/learning/courses/${courseId}/lessons/${lessonId}/` : null,
    false,
  );
  const [completed, setCompleted] = useState<string[]>([]);
  const [curriculumOpen, setCurriculumOpen] = useState(false);
  const consents = useConsents(!teacher);
  useBackLayer(curriculumOpen, () => setCurriculumOpen(false), 20);
  const recordCompletion = useCallback(
    (id: string) => setCompleted((value) => (value.includes(id) ? value : [...value, id])),
    [],
  );
  const course = outline.data;
  const lessons = course?.sections.flatMap((section) => section.lessons) ?? [];
  const index = lessons.findIndex((item) => item.id === lessonId);
  const next = lessons[index + 1];
  const previous = lessons[index - 1];
  if (course && !lessonId && lessons.length)
    return (
      <Navigate
        to={courseDestination(
          courseId,
          course.resumeLessonId || lessons.find((item) => !item.completed)?.id || lessons[0].id,
          teacher,
        )}
        replace
      />
    );
  return (
    <div className="h-full overflow-y-auto bg-[var(--theme-canvas)]">
      <div className="mx-auto max-w-7xl px-4 py-5 sm:px-8 sm:py-8">
        <Link
          to={teacher ? `/teacher/courses/${courseId}` : '/app/workspace'}
          className="mb-5 inline-flex min-h-11 items-center gap-2 text-sm text-zinc-400"
        >
          <ArrowLeft size={17} />
          {t(teacher ? 'course.manage' : 'My Courses')}
        </Link>
        <ResourceStatus {...outline} />
        {course && (
          <>
            <header className="mb-6">
              <p className="text-xs text-zinc-500">{course.teacher.name}</p>
              <h1 className="app-page-title mt-2 break-words font-semibold tracking-tight">
                {course.title}
              </h1>
            </header>
            <details open={curriculumOpen} onToggle={event => setCurriculumOpen(event.currentTarget.open)} className="mb-5 rounded-2xl border border-white/[0.08] bg-white/[0.02] p-4 lg:hidden">
              <summary className="cursor-pointer text-sm font-medium text-zinc-200">
                {t('course.curriculum')}{' '}
                <span className="ml-2 text-xs text-zinc-500">
                  {lessons.filter((item) => item.completed || completed.includes(item.id)).length}/
                  {lessons.length}
                </span>
              </summary>
              <div className="mt-4 max-h-[50dvh] overflow-y-auto">
                <Curriculum outline={course} completed={completed} lessonId={lessonId} teacher={teacher} />
              </div>
            </details>
            <div className="grid items-start gap-7 lg:grid-cols-[minmax(0,1fr)_280px] xl:grid-cols-[minmax(0,1fr)_320px]">
              <div className="min-w-0">
                {!lessons.length ? (
                  <p className="text-sm text-zinc-400">{t('course.noLessons')}</p>
                ) : (
                  <>
                    <ResourceStatus {...lesson} />
                    {lesson.data && consents.ready && !consents.pending.length && (
                      <LessonContent
                        key={lesson.data.lessonId}
                        lesson={lesson.data}
                        next={next ? courseDestination(courseId, next.id, teacher) : null}
                        autoplay={new URLSearchParams(location.search).get('autoplay') === '1'}
                        teacher={teacher}
                        onComplete={recordCompletion}
                      />
                    )}
                  </>
                )}
              </div>
              <aside className="hidden min-w-0 rounded-2xl border border-white/[0.08] bg-white/[0.02] p-4 lg:sticky lg:top-5 lg:block lg:max-h-[calc(100dvh-6rem)] lg:overflow-y-auto">
                <div className="mb-4 flex items-center justify-between gap-3">
                  <h2 className="text-sm font-medium">{t('course.curriculum')}</h2>
                  <span className="text-xs text-zinc-500">
                    {lessons.filter((item) => item.completed || completed.includes(item.id)).length}/
                    {lessons.length}
                  </span>
                </div>
                <Curriculum outline={course} completed={completed} lessonId={lessonId} teacher={teacher} />
                <nav
                  aria-label={t('course.lessonNavigation')}
                  className="mt-5 flex flex-wrap gap-2 border-t border-white/[0.07] pt-4"
                >
                  {previous && (
                    <Link to={courseDestination(courseId, previous.id, teacher)} className={secondaryClass}>
                      <ChevronLeft size={16} />
                      {t('course.previous')}
                    </Link>
                  )}
                  {next && (
                    <Link to={courseDestination(courseId, next.id, teacher)} className={secondaryClass}>
                      {t('course.next')}
                      <ChevronRight size={16} />
                    </Link>
                  )}
                </nav>
              </aside>
            </div>
          </>
        )}
      </div>
      {!teacher && <ConsentGate pending={consents.pending} onAccept={consents.accept} />}
    </div>
  );
}
