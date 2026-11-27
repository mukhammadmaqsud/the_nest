import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AlertCircle, ArrowLeft, CheckCircle2, ChevronDown, ChevronUp, Clock3, FileText, Loader2, Send, X } from 'lucide-react';
import { t, formatDate } from '@/i18n';
import { studentApi, type StudentTask } from '@/services/studentApi';
import ConsentGate from '@/components/ConsentGate';
import { useConsents } from '@/lib/useConsents';

const statusStyles: Record<string, string> = {
  NONE: 'border-white/10 bg-white/5 text-zinc-400',
  PENDING: 'border-amber-500/25 bg-amber-500/10 text-amber-400',
  GRADED: 'border-emerald-500/25 bg-emerald-500/10 text-emerald-400',
  REJECTED: 'border-red-500/25 bg-red-500/10 text-red-400',
};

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
    setExpanded(value => !value);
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
    <article className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-5">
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
              <span className="text-[var(--accent-secondary)] font-semibold">{t('groups.scoreOf', { score: submission.score, max: task.max_score })}</span>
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

      {task.instructions && (
        <p className="mt-3 whitespace-pre-line text-xs leading-5 text-zinc-400">{task.instructions}</p>
      )}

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
            onChange={event => setContent(event.target.value)}
            placeholder={t('groups.contentPlaceholder')}
            rows={4}
            maxLength={4000}
            className="w-full resize-y rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3 text-sm text-zinc-100 outline-none transition placeholder:text-zinc-500 focus:border-[var(--accent-border)] focus:bg-white/[0.06]"
          />
          <input
            value={fileUrl}
            onChange={event => setFileUrl(event.target.value)}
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

export default function StudentGroupTasks() {
  const { groupId } = useParams();
  const id = Number(groupId);
  const validId = Number.isInteger(id) && id > 0;

  const [now] = useState(() => Date.now());
  const [tasks, setTasks] = useState<StudentTask[] | null>(validId ? null : []);
  const [loadError, setLoadError] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    if (!validId) return;
    const controller = new AbortController();
    studentApi.getTasks(id, controller.signal)
      .then(setTasks)
      .catch(() => {
        if (!controller.signal.aborted) setLoadError(true);
      });
    return () => controller.abort();
  }, [id, validId, reloadTick]);

  const reload = () => { setLoadError(false); setReloadTick(tick => tick + 1); };
  const consents = useConsents(true);

  return (
    <div className="h-full overflow-y-auto bg-[var(--theme-canvas)] px-4 py-6 sm:px-8 sm:py-8 lg:px-12">
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="flex items-center gap-3">
          <Link
            to="/app/groups"
            aria-label={t('groups.backToGroups')}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-zinc-300 transition hover:bg-white/10"
          >
            <ArrowLeft size={17} />
          </Link>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-zinc-100 sm:text-3xl">{t('groups.tasksTitle')}</h1>
            <p className="mt-0.5 text-xs text-zinc-500">{t('groups.tasksHint')}</p>
          </div>
        </div>

        {tasks === null && !loadError && (
          <div className="flex items-center justify-center gap-2 py-16 text-sm text-zinc-500">
            <Loader2 size={16} className="animate-spin" /> {t('groups.loading')}
          </div>
        )}
        {loadError && (
          <div className="flex flex-col items-center gap-3 rounded-2xl border border-red-500/20 bg-red-500/[0.06] py-10 text-center">
            <AlertCircle size={20} className="text-red-400" />
            <p className="text-sm text-zinc-300">{t('groups.tasksLoadError')}</p>
            <button onClick={reload} className="min-h-11 rounded-xl border border-white/10 bg-white/5 px-4 text-xs font-medium text-zinc-200 transition hover:bg-white/10">
              {t('groups.retry')}
            </button>
          </div>
        )}
        {tasks !== null && tasks.length === 0 && !loadError && (
          <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-white/10 py-12 text-center">
            <FileText size={22} className="text-zinc-500" />
            <p className="text-sm text-zinc-300">{t('groups.noTasks')}</p>
          </div>
        )}
        {tasks !== null && tasks.length > 0 && consents.ready && consents.pending.length === 0 && (
          <div className="space-y-4">
            {tasks.map(task => <TaskCard key={task.id} task={task} groupId={id} now={now} onChanged={reload} />)}
          </div>
        )}
      </div>
      <ConsentGate pending={consents.pending} onAccept={consents.accept} />
    </div>
  );
}
