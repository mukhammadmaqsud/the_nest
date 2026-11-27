import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Clock3,
  ExternalLink,
  FileText,
  Loader2,
  MessageSquare,
  Send,
  X,
} from 'lucide-react';
import { formatDate, t } from '@/i18n';
import CourseVideo from '@/modules/courses/CourseVideo';
import ConsentGate from '@/components/ConsentGate';
import { useConsents } from '@/lib/useConsents';
import { useAuthStore } from '@/store/useAuthStore';
import {
  studentApi,
  type ClassChatMessage,
  type ClassHandout,
  type ClassLesson,
  type ClassTodoDay,
  type StudentClassDetail,
  type StudentTask,
} from '@/services/studentApi';

type Tab = 'lessons' | 'tasks' | 'chat';
type Segment = 'assignments' | 'handouts' | 'todos';

const panel = 'rounded-2xl border border-white/[0.08] bg-white/[0.025]';
const statusStyles: Record<string, string> = {
  NONE: 'border-white/10 bg-white/5 text-zinc-400',
  PENDING: 'border-amber-500/25 bg-amber-500/10 text-amber-400',
  GRADED: 'border-emerald-500/25 bg-emerald-500/10 text-emerald-400',
  REJECTED: 'border-red-500/25 bg-red-500/10 text-red-400',
};

function PanelError({ label, retry }: { label: string; retry: () => void }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-2xl border border-red-500/20 bg-red-500/[0.06] py-10 text-center">
      <AlertCircle size={20} className="text-red-400" />
      <p className="text-sm text-zinc-300">{label}</p>
      <button onClick={retry} className="min-h-11 rounded-xl border border-white/10 bg-white/5 px-4 text-xs font-medium text-zinc-200 transition hover:bg-white/10">
        {t('groups.retry')}
      </button>
    </div>
  );
}

function PanelEmpty({ icon, title }: { icon: React.ReactNode; title: string }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-white/10 py-12 text-center">
      <span className="text-zinc-500">{icon}</span>
      <p className="text-sm text-zinc-300">{title}</p>
    </div>
  );
}

function LessonsTab({ groupId }: { groupId: number }) {
  const [lessons, setLessons] = useState<ClassLesson[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [tick, setTick] = useState(0);
  const [openId, setOpenId] = useState<number | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    studentApi.getLessons(groupId, controller.signal)
      .then((rows) => {
        setLessons(rows);
        setOpenId((current) => current ?? rows[0]?.id ?? null);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [groupId, tick]);

  if (failed) return <PanelError label={t('class.lessonsLoadError')} retry={() => { setFailed(false); setTick((value) => value + 1); }} />;
  if (lessons === null)
    return (
      <div className="flex items-center justify-center gap-2 py-16 text-sm text-zinc-500">
        <Loader2 size={16} className="animate-spin" /> {t('groups.loading')}
      </div>
    );
  if (!lessons.length) return <PanelEmpty icon={<BookOpen size={22} />} title={t('class.lessonsEmpty')} />;

  return (
    <div className="space-y-3">
      {lessons.map((lesson, index) => {
        const open = openId === lesson.id;
        return (
          <article key={lesson.id} className={panel}>
            <button
              type="button"
              onClick={() => setOpenId(open ? null : lesson.id)}
              aria-expanded={open}
              className="flex w-full items-center gap-3 px-5 py-4 text-left"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--accent-border)] bg-[var(--accent-muted)] text-xs font-semibold text-[var(--accent-secondary)]">
                {String(index + 1).padStart(2, '0')}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-zinc-100">{lesson.title}</span>
                <span className="mt-0.5 flex items-center gap-2 text-[11px] text-zinc-500">
                  {lesson.video_url && <span className="inline-flex items-center gap-1"><BookOpen size={11} />{t('class.lessonVideo')}</span>}
                  <span>{formatDate(lesson.created_at, { day: 'numeric', month: 'short' })}</span>
                </span>
              </span>
              {open ? <ChevronUp size={16} className="text-zinc-500" /> : <ChevronDown size={16} className="text-zinc-500" />}
            </button>
            {open && (lesson.content || lesson.video_url) && (
              <div className="space-y-4 border-t border-white/[0.06] px-5 pb-5 pt-4">
                {lesson.video_url && (
                  <CourseVideo
                    url={lesson.video_url}
                    title={lesson.title}
                    start={0}
                    autoplay={false}
                    protect
                    onSample={async () => undefined}
                    onEnded={() => undefined}
                  />
                )}
                {lesson.content && (
                  <p className="whitespace-pre-line text-sm leading-7 text-zinc-300">{lesson.content}</p>
                )}
              </div>
            )}
          </article>
        );
      })}
    </div>
  );
}

function TaskCard({ task, groupId, now, onChanged }: { task: StudentTask; groupId: number; now: number; onChanged: () => void }) {
  const submission = task.own_submission;
  const state = submission?.status ?? 'NONE';
  const pastDeadline = !!task.deadline && new Date(task.deadline).getTime() < now;
  const locked = submission?.status === 'GRADED';
  const cannotSubmit = locked || pastDeadline;

  const [expanded, setExpanded] = useState(false);
  const [content, setContent] = useState(submission?.content ?? '');
  const [fileUrl, setFileUrl] = useState(submission?.file_url ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const openForm = () => {
    setContent(submission?.content ?? '');
    setFileUrl(submission?.file_url ?? '');
    setError(null);
    setExpanded((value) => !value);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving || cannotSubmit) return;
    setSaving(true);
    setError(null);
    try {
      await studentApi.submitTask(groupId, task.id, { content: content.trim(), file_url: fileUrl.trim() });
      setExpanded(false);
      onChanged();
    } catch (err: any) {
      setError(err?.message || t('groups.submitFailed'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <article className={`${panel} p-5`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h3 className="text-base font-semibold text-zinc-100">{task.title}</h3>
          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px]">
            <span className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-medium ${statusStyles[state]}`}>
              {state === 'NONE' && t('groups.statusNotSubmitted')}
              {state === 'PENDING' && <><Clock3 size={11} />{t('groups.statusPending')}</>}
              {state === 'GRADED' && <><CheckCircle2 size={11} />{t('groups.statusGraded')}</>}
              {state === 'REJECTED' && <><X size={11} />{t('groups.statusRejected')}</>}
            </span>
            {submission?.status === 'GRADED' && submission.score != null && (
              <span className="font-semibold text-[var(--accent-secondary)]">{t('groups.scoreOf', { score: submission.score, max: task.max_score })}</span>
            )}
            {task.deadline && (
              <span className={pastDeadline ? 'text-red-400' : 'text-zinc-500'}>
                {pastDeadline ? t('groups.deadlinePassed') : t('groups.dueDate', { date: formatDate(task.deadline, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) })}
              </span>
            )}
          </div>
        </div>
        {!cannotSubmit && (
          <button
            onClick={openForm}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3.5 text-xs font-medium text-zinc-200 transition hover:bg-white/10"
          >
            {expanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            {expanded ? t('groups.collapse') : submission ? t('groups.updateAction') : t('groups.submitAction')}
          </button>
        )}
      </div>

      {task.instructions && <p className="mt-3 whitespace-pre-line text-xs leading-5 text-zinc-400">{task.instructions}</p>}

      {submission?.status === 'GRADED' && submission.feedback && (
        <div className="mt-3 rounded-xl border border-[var(--accent-border)] bg-[var(--accent-muted)] p-3.5">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--accent-secondary)]">{t('groups.feedbackTitle')}</p>
          <p className="mt-1 whitespace-pre-line text-xs leading-5 text-zinc-300">{submission.feedback}</p>
        </div>
      )}

      {locked && (
        <p className="mt-3 flex items-center gap-2 text-xs text-zinc-500"><CheckCircle2 size={13} className="text-emerald-400" />{t('groups.gradedLock')}</p>
      )}
      {pastDeadline && submission?.status !== 'GRADED' && (
        <p className="mt-3 flex items-center gap-2 text-xs text-red-400"><AlertCircle size={13} />{t('groups.deadlinePassed')}</p>
      )}

      {expanded && !cannotSubmit && (
        <form onSubmit={handleSubmit} className="mt-4 space-y-3 border-t border-white/[0.06] pt-4">
          <textarea
            value={content}
            onChange={(event) => setContent(event.target.value)}
            placeholder={t('groups.contentPlaceholder')}
            rows={4}
            maxLength={4000}
            className="w-full resize-y rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3 text-sm text-zinc-100 outline-none transition placeholder:text-zinc-500 focus:border-[var(--accent-border)] focus:bg-white/[0.06]"
          />
          <input
            value={fileUrl}
            onChange={(event) => setFileUrl(event.target.value)}
            placeholder={t('groups.fileUrlPlaceholder')}
            type="url"
            inputMode="url"
            autoComplete="off"
            maxLength={500}
            className="min-h-11 w-full rounded-xl border border-white/10 bg-white/[0.04] px-4 text-sm text-zinc-100 outline-none transition placeholder:text-zinc-500 focus:border-[var(--accent-border)] focus:bg-white/[0.06]"
          />
          {error && <p className="flex items-center gap-2 text-xs text-red-400"><AlertCircle size={14} />{error}</p>}
          <div className="flex items-center justify-between gap-3">
            <span className="text-[11px] text-zinc-600">{content.length > 3500 ? `${content.length}/4000` : ''}</span>
            <button
              type="submit"
              disabled={saving || (!content.trim() && !fileUrl.trim())}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[var(--accent)] px-5 text-xs font-semibold text-white shadow-lg shadow-[var(--accent-glow)] transition hover:opacity-90 disabled:opacity-50"
            >
              {saving ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
              {saving ? t('groups.submitting') : submission ? t('groups.updateAction') : t('groups.submitAction')}
            </button>
          </div>
        </form>
      )}

      {submission && !expanded && (
        <details className="mt-3 border-t border-white/[0.06] pt-3">
          <summary className="flex min-h-11 cursor-pointer items-center gap-2 text-xs text-zinc-500 transition hover:text-zinc-300">
            <FileText size={13} /> {t('groups.myWork')} · {formatDate(submission.submitted_at, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
          </summary>
          {submission.content && <p className="mt-2 whitespace-pre-line text-xs leading-5 text-zinc-400">{submission.content}</p>}
          {submission.file_url && (
            <a href={submission.file_url} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1 text-xs text-[var(--accent-secondary)] hover:underline">
              <FileText size={12} /> {t('groups.fileLink')}
            </a>
          )}
        </details>
      )}
    </article>
  );
}

function AssignmentsSegment({ groupId }: { groupId: number }) {
  const [now] = useState(() => Date.now());
  const [tasks, setTasks] = useState<StudentTask[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    studentApi.getTasks(groupId, controller.signal)
      .then(setTasks)
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [groupId, tick]);

  if (failed) return <PanelError label={t('groups.tasksLoadError')} retry={() => { setFailed(false); setTick((value) => value + 1); }} />;
  if (tasks === null)
    return (
      <div className="flex items-center justify-center gap-2 py-16 text-sm text-zinc-500">
        <Loader2 size={16} className="animate-spin" /> {t('groups.loading')}
      </div>
    );
  if (!tasks.length) return <PanelEmpty icon={<ClipboardList size={22} />} title={t('groups.noTasks')} />;
  return (
    <div className="space-y-4">
      {tasks.map((task) => (
        <TaskCard key={task.id} task={task} groupId={groupId} now={now} onChanged={() => setTick((value) => value + 1)} />
      ))}
    </div>
  );
}

function HandoutsSegment({ groupId }: { groupId: number }) {
  const [handouts, setHandouts] = useState<ClassHandout[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    studentApi.getHandouts(groupId, controller.signal)
      .then(setHandouts)
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [groupId, tick]);

  if (failed) return <PanelError label={t('class.handoutsLoadError')} retry={() => { setFailed(false); setTick((value) => value + 1); }} />;
  if (handouts === null)
    return (
      <div className="flex items-center justify-center gap-2 py-16 text-sm text-zinc-500">
        <Loader2 size={16} className="animate-spin" /> {t('groups.loading')}
      </div>
    );
  if (!handouts.length) return <PanelEmpty icon={<FileText size={22} />} title={t('class.handoutsEmpty')} />;

  return (
    <div className="space-y-3">
      {handouts.map((handout) => (
        <a
          key={handout.id}
          href={handout.file_url}
          target="_blank"
          rel="noopener noreferrer"
          className={`${panel} flex items-start gap-3 p-4 transition hover:border-[var(--accent-border)] hover:bg-white/[0.04]`}
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-zinc-300">
            <FileText size={17} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold text-zinc-100">{handout.title}</span>
            {handout.description && <span className="mt-1 block text-xs leading-5 text-zinc-400">{handout.description}</span>}
          </span>
          <ExternalLink size={15} className="mt-1 shrink-0 text-zinc-500" />
        </a>
      ))}
    </div>
  );
}

function todosDayLabel(day: string) {
  const today = new Date();
  const key = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  if (day === key) return t('class.todoToday');
  return formatDate(day, { day: 'numeric', month: 'long', weekday: 'short' });
}

function TodosSegment({ groupId }: { groupId: number }) {
  const [days, setDays] = useState<ClassTodoDay[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [tick, setTick] = useState(0);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    studentApi.getTodoDays(groupId, controller.signal)
      .then(setDays)
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [groupId, tick]);

  const toggle = async (itemId: number, completed: boolean) => {
    if (busyId !== null) return;
    setBusyId(itemId);
    setError(null);
    try {
      const result = await studentApi.toggleTodoItem(groupId, itemId, completed);
      setDays((current) => (current ?? []).map((day) => {
        if (!day.items.some((item) => item.id === itemId)) return day;
        const items = day.items.map((item) => item.id === itemId
          ? { ...item, completed: result.completed, completed_at: result.completed_at }
          : item);
        return { ...day, items, points_earned: items.reduce((sum, item) => sum + (item.completed ? item.points : 0), 0) };
      }));
    } catch {
      setError(t('class.todoToggleFailed'));
    } finally {
      setBusyId(null);
    }
  };

  if (failed) return <PanelError label={t('class.todoLoadError')} retry={() => { setFailed(false); setTick((value) => value + 1); }} />;
  if (days === null)
    return (
      <div className="flex items-center justify-center gap-2 py-16 text-sm text-zinc-500">
        <Loader2 size={16} className="animate-spin" /> {t('groups.loading')}
      </div>
    );
  if (!days.length) return <PanelEmpty icon={<CheckCircle2 size={22} />} title={t('class.todoEmpty')} />;

  return (
    <div className="space-y-4">
      {error && <p className="flex items-center gap-2 text-xs text-red-400"><AlertCircle size={14} />{error}</p>}
      {days.map((day) => {
        const percent = day.points_total ? Math.round((day.points_earned / day.points_total) * 100) : 0;
        return (
          <section key={day.id} className={panel}>
            <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] px-5 py-3.5">
              <div>
                <h3 className="text-sm font-semibold text-zinc-100">{day.title || todosDayLabel(day.day)}</h3>
                <p className="mt-0.5 text-[11px] text-zinc-500">{todosDayLabel(day.day)}</p>
              </div>
              <div className="flex items-center gap-3">
                <span className={`text-xs font-semibold ${percent === 100 ? 'text-emerald-400' : 'text-[var(--accent-secondary)]'}`}>
                  {t('class.todoPoints', { earned: day.points_earned, total: day.points_total })}
                </span>
                <div className="h-1.5 w-20 overflow-hidden rounded-full bg-white/10">
                  <div className="h-full rounded-full bg-[var(--accent)] transition-all" style={{ width: `${percent}%` }} />
                </div>
              </div>
            </header>
            <ul className="divide-y divide-white/[0.05]">
              {day.items.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => void toggle(item.id, !item.completed)}
                    disabled={busyId !== null}
                    aria-pressed={item.completed}
                    className="flex w-full items-center gap-3 px-5 py-3.5 text-left transition hover:bg-white/[0.03] disabled:opacity-60"
                  >
                    <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border transition ${
                      item.completed ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-400' : 'border-white/15 bg-white/5 text-transparent'
                    }`}>
                      {busyId === item.id ? <Loader2 size={13} className="animate-spin text-zinc-400" /> : <Check size={14} />}
                    </span>
                    <span className={`min-w-0 flex-1 text-sm ${item.completed ? 'text-zinc-500 line-through' : 'text-zinc-200'}`}>
                      {item.text}
                    </span>
                    <span className="shrink-0 rounded-md border border-white/10 bg-white/5 px-2 py-0.5 text-[11px] font-medium text-zinc-400">
                      {item.points}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

function TasksTab({ groupId }: { groupId: number }) {
  const [segment, setSegment] = useState<Segment>('assignments');
  const segments: { id: Segment; label: string }[] = [
    { id: 'assignments', label: t('class.segmentAssignments') },
    { id: 'handouts', label: t('class.segmentHandouts') },
    { id: 'todos', label: t('class.segmentTodos') },
  ];
  return (
    <div className="space-y-4">
      <div role="group" aria-label={t('class.taskSections')} className="flex flex-wrap gap-2">
        {segments.map((row) => (
          <button
            key={row.id}
            type="button"
            aria-pressed={segment === row.id}
            onClick={() => setSegment(row.id)}
            className={`min-h-10 rounded-xl border px-4 text-xs font-medium transition ${
              segment === row.id
                ? 'border-[var(--accent-border)] bg-[var(--accent-muted)] text-[var(--accent-soft)]'
                : 'border-white/10 bg-white/[0.03] text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-200'
            }`}
          >
            {row.label}
          </button>
        ))}
      </div>
      {segment === 'assignments' && <AssignmentsSegment groupId={groupId} />}
      {segment === 'handouts' && <HandoutsSegment groupId={groupId} />}
      {segment === 'todos' && <TodosSegment groupId={groupId} />}
    </div>
  );
}

function ChatTab({ groupId }: { groupId: number }) {
  const userId = useAuthStore((state) => state.user?.id);
  const [messages, setMessages] = useState<ClassChatMessage[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const lastId = useRef(0);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = () => {
      studentApi.getChat(groupId, lastId.current || null)
        .then((rows) => {
          if (cancelled) return;
          setFailed(false);
          if (!rows.length) return;
          lastId.current = rows[rows.length - 1].id;
          setMessages((current) => [...(current ?? []), ...rows]);
        })
        .catch(() => {
          if (!cancelled) setFailed(true);
        });
    };
    load();
    const timer = setInterval(load, 5000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [groupId, tick]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: 'end' });
  }, [messages]);

  const send = async (event: React.FormEvent) => {
    event.preventDefault();
    const text = body.trim();
    if (!text || sending) return;
    setSending(true);
    setSendError(null);
    try {
      const message = await studentApi.sendChat(groupId, text);
      lastId.current = Math.max(lastId.current, message.id);
      setMessages((current) => [...(current ?? []), message]);
      setBody('');
    } catch (error: any) {
      setSendError(error?.message || t('class.chatSendFailed'));
    } finally {
      setSending(false);
    }
  };

  return (
    <section className={`${panel} flex h-[calc(100dvh-20rem)] min-h-[22rem] flex-col overflow-hidden`}>
      <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4 sm:px-5">
        {failed && messages === null && (
          <PanelError label={t('class.chatLoadError')} retry={() => { setFailed(false); setTick((value) => value + 1); }} />
        )}
        {messages === null && !failed && (
          <div className="flex items-center justify-center gap-2 py-10 text-sm text-zinc-500">
            <Loader2 size={16} className="animate-spin" /> {t('groups.loading')}
          </div>
        )}
        {messages !== null && messages.length === 0 && (
          <div className="flex flex-col items-center gap-2 py-10 text-center">
            <MessageSquare size={22} className="text-zinc-500" />
            <p className="text-sm text-zinc-400">{t('class.chatEmpty')}</p>
          </div>
        )}
        {messages?.map((message) => {
          const mine = String(message.sender_id) === userId;
          return (
            <div key={message.id} className={`flex gap-2.5 ${mine ? 'flex-row-reverse' : ''}`}>
              <span className={`flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full text-[11px] font-semibold ${message.sender_role === 'teacher' ? 'bg-[var(--accent-muted)] text-[var(--accent-secondary)]' : 'bg-white/10 text-zinc-300'}`}>
                {message.sender_avatar
                  ? <img src={message.sender_avatar} alt="" className="h-full w-full object-cover" />
                  : message.sender_name.slice(0, 1).toUpperCase()}
              </span>
              <div className={`max-w-[80%] ${mine ? 'items-end text-right' : ''} flex flex-col`}>
                <span className="mb-1 flex items-center gap-1.5 text-[11px] text-zinc-500">
                  {message.sender_name}
                  {message.sender_role === 'teacher' && (
                    <span className="rounded border border-[var(--accent-border)] px-1 text-[9px] uppercase tracking-wide text-[var(--accent-secondary)]">
                      {t('groups.teacherLabel')}
                    </span>
                  )}
                  <span>·</span>
                  <span>{formatDate(message.created_at, { hour: '2-digit', minute: '2-digit' })}</span>
                </span>
                <p className={`whitespace-pre-line break-words rounded-2xl px-3.5 py-2 text-sm leading-6 ${
                  mine ? 'rounded-tr-md bg-[var(--accent)] text-white' : 'rounded-tl-md border border-white/[0.08] bg-white/[0.05] text-zinc-200'
                }`}>
                  {message.body}
                </p>
              </div>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>
      {sendError && <p className="flex items-center gap-2 px-5 pb-2 text-xs text-red-400"><AlertCircle size={13} />{sendError}</p>}
      <form onSubmit={send} className="flex items-center gap-2 border-t border-white/[0.07] p-3 sm:p-4">
        <input
          value={body}
          onChange={(event) => setBody(event.target.value)}
          placeholder={t('class.chatPlaceholder')}
          maxLength={2000}
          className="min-h-11 flex-1 rounded-xl border border-white/10 bg-white/[0.04] px-4 text-sm text-zinc-100 outline-none transition placeholder:text-zinc-500 focus:border-[var(--accent-border)] focus:bg-white/[0.06]"
        />
        <button
          type="submit"
          disabled={!body.trim() || sending}
          aria-label={t('class.chatSend')}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--accent)] text-white shadow-lg shadow-[var(--accent-glow)] transition hover:opacity-90 disabled:opacity-50"
        >
          {sending ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
        </button>
      </form>
    </section>
  );
}

export default function StudentClass() {
  const { groupId } = useParams();
  const id = Number(groupId);
  const validId = Number.isInteger(id) && id > 0;
  const [tab, setTab] = useState<Tab>('lessons');
  const [detail, setDetail] = useState<StudentClassDetail | null>(null);
  const [detailFailed, setDetailFailed] = useState(false);
  const consents = useConsents(true);

  useEffect(() => {
    if (!validId) return;
    const controller = new AbortController();
    studentApi.getGroupDetail(id, controller.signal)
      .then(setDetail)
      .catch(() => {
        if (!controller.signal.aborted) setDetailFailed(true);
      });
    return () => controller.abort();
  }, [id, validId]);

  if (!validId || detailFailed) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 bg-[var(--theme-canvas)] px-6 text-center">
        <p className="text-sm text-zinc-400">{t('class.notFound')}</p>
        <Link to="/app/workspace" className="text-xs text-[var(--accent-secondary)] hover:underline">
          {t('class.backToWorkspace')}
        </Link>
      </div>
    );
  }

  const tabs: { id: Tab; label: string; icon: React.ReactNode }[] = [
    { id: 'lessons', label: t('class.lessonsTab'), icon: <BookOpen size={15} /> },
    { id: 'tasks', label: t('class.tasksTab'), icon: <ClipboardList size={15} /> },
    { id: 'chat', label: t('class.chatTab'), icon: <MessageSquare size={15} /> },
  ];

  return (
    <div className="h-full overflow-y-auto bg-[var(--theme-canvas)] px-4 py-6 sm:px-8 sm:py-8 lg:px-12">
      <div className="mx-auto max-w-4xl space-y-6">
        <div>
          <Link
            to="/app/workspace"
            className="inline-flex items-center gap-1.5 text-xs text-zinc-400 transition hover:text-zinc-200"
          >
            <ArrowLeft size={14} />
            {t('class.backToWorkspace')}
          </Link>
          <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
            <div className="min-w-0">
              <h1 className="break-words text-2xl font-bold tracking-tight text-zinc-100 sm:text-3xl">
                {detail?.name ?? t('groups.loading')}
              </h1>
              {detail && (
                <p className="mt-1 text-sm text-zinc-400">
                  {t('groups.teacherLabel')}: {detail.teacher_name}
                  {detail.description && <span className="text-zinc-600"> · {detail.description}</span>}
                </p>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1 overflow-x-auto border-b border-white/[0.08]">
          {tabs.map((row) => (
            <button
              key={row.id}
              type="button"
              aria-pressed={tab === row.id}
              onClick={() => setTab(row.id)}
              className={`inline-flex min-h-11 shrink-0 items-center gap-2 border-b-2 px-3.5 text-xs font-medium transition sm:text-sm ${
                tab === row.id
                  ? 'border-[var(--accent)] text-zinc-100'
                  : 'border-transparent text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {row.icon}
              {row.label}
            </button>
          ))}
        </div>

        {consents.ready && consents.pending.length === 0 && (
          <>
            {tab === 'lessons' && <LessonsTab groupId={id} />}
            {tab === 'tasks' && <TasksTab groupId={id} />}
            {tab === 'chat' && <ChatTab groupId={id} />}
          </>
        )}
      </div>
      <ConsentGate pending={consents.pending} onAccept={consents.accept} />
    </div>
  );
}
