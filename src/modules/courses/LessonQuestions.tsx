import { useEffect, useRef, useState, type FormEvent } from 'react';
import { MessageCircle, Send } from 'lucide-react';
import { t, formatDate } from '@/i18n';
import { api } from '@/lib/api';
import { useLearningResource } from './api';
import { ResourceStatus } from './CourseUI';
import { buttonClass, courseError, fieldClass, secondaryClass } from './courseStyles';

interface Question {
  id: string;
  body: string;
  createdAt: string;
  author: { id: string; name: string; nickname: string };
  isTeacher: boolean;
  replyCount: number;
}
interface QuestionPage {
  items: Question[];
  nextCursor: string | null;
}

function QuestionForm({
  path,
  parentId,
  onPosted,
}: {
  path: string;
  parentId?: string;
  onPosted: () => void;
}) {
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api(path, { method: 'POST', body: JSON.stringify({ body, ...(parentId ? { parentId } : {}) }) });
      setBody('');
      onPosted();
    } catch (error) {
      setError(courseError(error));
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={(event) => void submit(event)} className="mt-4">
      <label className="sr-only" htmlFor={`question-${parentId ?? 'new'}`}>
        {t(parentId ? 'course.writeReply' : 'course.writeQuestion')}
      </label>
      <textarea
        id={`question-${parentId ?? 'new'}`}
        value={body}
        onChange={(event) => setBody(event.target.value)}
        required
        maxLength={4000}
        rows={3}
        placeholder={t(parentId ? 'course.writeReply' : 'course.writeQuestion')}
        className={fieldClass}
      />
      <div className="mt-3 flex items-center justify-between gap-3">
        <span className="text-xs text-zinc-400">{body.length}/4000</span>
        <button disabled={busy || !body.trim()} className={buttonClass}>
          <Send size={15} />
          {t(busy ? 'course.sending' : 'course.send')}
        </button>
      </div>
      {error && (
        <p role="alert" className="mt-3 text-sm text-red-300">
          {error}
        </p>
      )}
    </form>
  );
}

function QuestionBody({ question }: { question: Question }) {
  return (
    <>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
        <span className="font-medium text-zinc-200">{question.author.name || question.author.nickname}</span>
        {question.isTeacher && (
          <span className="rounded-full bg-accent-muted px-2 py-0.5 text-accent-soft">
            {t('course.teacher')}
          </span>
        )}
        <time dateTime={question.createdAt} className="text-zinc-400">
          {formatDate(question.createdAt, {
            day: 'numeric',
            month: 'short',
            hour: '2-digit',
            minute: '2-digit',
          })}
        </time>
      </div>
      <p className="course-description mt-3 whitespace-pre-wrap break-words text-sm leading-7 text-zinc-300">
        {question.body}
      </p>
    </>
  );
}

function QuestionThread({
  question,
  path,
  refresh,
}: {
  question: Question;
  path: string;
  refresh: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [after, setAfter] = useState('0');
  const resource = useLearningResource<QuestionPage>(
    open ? `${path}${question.id}/replies/?after=${after}` : null,
  );
  return (
    <article className="rounded-2xl border border-white/[0.07] p-4 sm:p-5">
      <QuestionBody question={question} />
      <button
        type="button"
        className="mt-2 inline-flex min-h-11 items-center gap-2 text-xs text-accent-soft"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <MessageCircle size={15} />
        {t('course.replies', { count: question.replyCount })}
      </button>
      {open && (
        <div className="mt-2 border-l border-white/10 pl-4">
          <ResourceStatus {...resource} />
          {resource.data && (
            <>
              <div className="space-y-5">
                {resource.data.items.map((reply) => (
                  <div key={reply.id}>
                    <QuestionBody question={reply} />
                  </div>
                ))}
              </div>
              <div className="mt-3 flex gap-3">
                {after !== '0' && (
                  <button type="button" className={secondaryClass} onClick={() => setAfter('0')}>
                    {t('course.firstPage')}
                  </button>
                )}
                {resource.data.nextCursor && (
                  <button
                    type="button"
                    className={secondaryClass}
                    onClick={() => setAfter(resource.data!.nextCursor!)}
                  >
                    {t('course.moreReplies')}
                  </button>
                )}
              </div>
            </>
          )}
          <QuestionForm
            path={path}
            parentId={question.id}
            onPosted={() => {
              resource.retry();
              refresh();
            }}
          />
        </div>
      )}
    </article>
  );
}

export default function LessonQuestions({ path }: { path: string }) {
  const [after, setAfter] = useState('0');
  const resource = useLearningResource<QuestionPage>(`${path}?after=${after}`);
  const retry = useRef(resource.retry);
  useEffect(() => {
    retry.current = resource.retry;
  });
  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') retry.current();
    }, 30_000);
    return () => clearInterval(timer);
  }, []);
  return (
    <section aria-labelledby="lesson-questions" className="mt-8 border-t border-white/[0.07] pt-6">
      <h2 id="lesson-questions" className="text-lg font-medium">
        {t('course.questions')}
      </h2>
      <p className="mt-2 text-sm text-zinc-400">{t('course.questionsHint')}</p>
      <QuestionForm
        path={path}
        onPosted={() => {
          if (after !== '0') setAfter('0');
          else resource.retry();
        }}
      />
      <div className="mt-5">
        <ResourceStatus {...resource} />
        {resource.data && (
          <>
            {resource.data.items.length ? (
              <div className="space-y-3">
                {resource.data.items.map((question) => (
                  <QuestionThread
                    key={question.id}
                    question={question}
                    path={path}
                    refresh={resource.retry}
                  />
                ))}
              </div>
            ) : (
              <p className="py-5 text-sm text-zinc-400">{t('course.noQuestions')}</p>
            )}
            <div className="mt-4 flex gap-3">
              {after !== '0' && (
                <button type="button" className={secondaryClass} onClick={() => setAfter('0')}>
                  {t('course.firstPage')}
                </button>
              )}
              {resource.data.nextCursor && (
                <button
                  type="button"
                  className={secondaryClass}
                  onClick={() => setAfter(resource.data!.nextCursor!)}
                >
                  {t('course.moreQuestions')}
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
