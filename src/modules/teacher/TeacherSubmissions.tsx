import React, { useEffect, useState } from 'react';
import { formatDate, t } from '@/i18n';
import { useParams, Link } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  ExternalLink,
  MessageSquare,
  Award,
  X,
  AlertCircle,
  FileText,
} from 'lucide-react';
import { useTeacherStore } from '@/store/useTeacherStore';
import type { Submission } from '@/services/teacherApi';

export default function TeacherSubmissions() {
  const { groupId: groupIdParam, taskId: taskIdParam } = useParams<{
    groupId: string;
    taskId: string;
  }>();
  const groupId = parseInt(groupIdParam || '0', 10);
  const taskId = parseInt(taskIdParam || '0', 10);

  const {
    currentTask,
    submissions,
    isLoading,
    isSaving,
    error,
    loadTask,
    loadSubmissions,
    gradeSubmission,
    clearError,
  } = useTeacherStore();

  const [filter, setFilter] = useState<'all' | 'pending' | 'graded'>('all');

  // Grading Modal State
  const [selectedSub, setSelectedSub] = useState<Submission | null>(null);
  const [gradeScore, setGradeScore] = useState<number>(100);
  const [gradeFeedback, setGradeFeedback] = useState<string>('');
  const [gradeError, setGradeError] = useState<string | null>(null);

  useEffect(() => {
    if (groupId && taskId) {
      void loadTask(groupId, taskId);
      void loadSubmissions(groupId, taskId);
    }
  }, [groupId, taskId, loadTask, loadSubmissions]);

  const handleOpenGradeModal = (sub: Submission) => {
    setSelectedSub(sub);
    setGradeScore(sub.score ?? (currentTask?.max_score ?? 100));
    setGradeFeedback(sub.feedback || '');
    setGradeError(null);
  };

  const handleGradeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSub) return;

    const max = currentTask?.max_score ?? 100;
    if (gradeScore < 0 || gradeScore > max) {
      setGradeError(t('teacher.scoreRangeError', { max }));
      return;
    }

    try {
      await gradeSubmission(groupId, taskId, selectedSub.id, {
        score: gradeScore,
        feedback: gradeFeedback.trim(),
      });
      setSelectedSub(null);
    } catch (err: any) {
      setGradeError(err.message || t('teacher.gradeSaveError'));
    }
  };

  const filteredSubmissions = submissions.filter((s) => {
    if (filter === 'pending') return s.status === 'PENDING';
    if (filter === 'graded') return s.status === 'GRADED';
    return true;
  });

  return (
    <div className="h-full overflow-y-auto bg-[var(--theme-canvas)] px-4 py-6 sm:px-8 sm:py-8 lg:px-12">
      <div className="mx-auto max-w-5xl space-y-6">
        {/* Navigation & Header */}
        <div>
          <Link
            to={`/teacher/groups/${groupId}`}
            className="inline-flex items-center gap-1.5 text-xs text-zinc-400 transition hover:text-zinc-200"
          >
            <ArrowLeft size={14} />
            {t('teacher.backToGroup')}
          </Link>

          <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <span className="text-xs uppercase tracking-wider text-[var(--accent-secondary)]">
                {t('teacher.taskResponsesLabel')}
              </span>
              <h1 className="mt-1 text-2xl font-bold tracking-tight text-zinc-100">
                {currentTask?.title || t('teacher.defaultTaskTitle')}
              </h1>
              <p className="mt-1 text-xs text-zinc-400">
                {t('teacher.maxScorePrefix')} <span className="font-semibold text-zinc-200">{t('teacher.countBall', { count: currentTask?.max_score ?? 100 })}</span>
              </p>
            </div>

            {/* Filter pills */}
            <div className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.025] p-1 text-xs">
              <button
                onClick={() => setFilter('all')}
                className={`rounded-lg px-3 py-1.5 font-medium transition ${
                  filter === 'all'
                    ? 'bg-white/10 text-white'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {t('teacher.filterAll', { count: submissions.length })}
              </button>
              <button
                onClick={() => setFilter('pending')}
                className={`rounded-lg px-3 py-1.5 font-medium transition ${
                  filter === 'pending'
                    ? 'bg-amber-500/20 text-amber-300'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {t('teacher.filterPending', { count: submissions.filter((s) => s.status === 'PENDING').length })}
              </button>
              <button
                onClick={() => setFilter('graded')}
                className={`rounded-lg px-3 py-1.5 font-medium transition ${
                  filter === 'graded'
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {t('teacher.filterGraded', { count: submissions.filter((s) => s.status === 'GRADED').length })}
              </button>
            </div>
          </div>
        </div>

        {/* Global Error Banner */}
        {error && (
          <div className="flex items-center justify-between rounded-xl border border-red-500/20 bg-red-500/10 p-4 text-xs text-red-400">
            <div className="flex items-center gap-2">
              <AlertCircle size={16} />
              <span>{error}</span>
            </div>
            <button onClick={clearError} className="text-zinc-400 hover:text-white">
              <X size={14} />
            </button>
          </div>
        )}

        {/* Submissions List */}
        {isLoading && submissions.length === 0 ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-28 animate-pulse rounded-2xl border border-white/[0.06] bg-white/[0.02]"
              />
            ))}
          </div>
        ) : filteredSubmissions.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-white/10 p-12 text-center">
            <FileText size={24} className="mx-auto text-zinc-500" />
            <h3 className="mt-3 text-sm font-semibold text-zinc-300">
              {t('teacher.noSubmissionsTitle')}
            </h3>
            <p className="mt-1 text-xs text-zinc-500">
              {filter === 'pending'
                ? t('teacher.noPendingSubs')
                : t('teacher.noSubsYet')}
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {filteredSubmissions.map((sub) => (
              <div
                key={sub.id}
                className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-5 transition hover:border-white/15"
              >
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  {/* Student details */}
                  <div className="flex items-start gap-3.5">
                    {sub.student_avatar ? (
                      <img
                        src={sub.student_avatar}
                        alt={sub.student_name}
                        className="h-10 w-10 rounded-full object-cover"
                      />
                    ) : (
                      <div className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 font-bold text-zinc-200">
                        {sub.student_name.charAt(0).toUpperCase()}
                      </div>
                    )}
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-zinc-100">{sub.student_name}</span>
                        <span className="font-mono text-xs text-zinc-500">
                          @{sub.student_nickname || 'student'}
                        </span>
                      </div>
                      <span className="mt-0.5 flex items-center gap-1 text-[11px] text-zinc-500">
                        <Clock size={12} />
                        {t('teacher.submittedLabel')}{' '}
                        {formatDate(sub.submitted_at, {
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                  </div>

                  {/* Status & Grade Action */}
                  <div className="flex items-center gap-3">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${
                        sub.status === 'GRADED'
                          ? 'border border-emerald-500/20 bg-emerald-500/10 text-emerald-400'
                          : 'border border-amber-500/20 bg-amber-500/10 text-amber-400'
                      }`}
                    >
                      {sub.status === 'GRADED' ? (
                        <>
                          <CheckCircle2 size={13} />
                          {t('teacher.scoreOfMax', { score: sub.score ?? '', max: sub.max_score })}
                        </>
                      ) : (
                        <>
                          <Clock size={13} />
                          {t('teacher.statusPending')}
                        </>
                      )}
                    </span>
                    <button
                      onClick={() => handleOpenGradeModal(sub)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-white shadow-md transition hover:opacity-90"
                    >
                      <Award size={13} />
                      {sub.status === 'GRADED' ? t('teacher.changeGrade') : t('teacher.grade')}
                    </button>
                  </div>
                </div>

                {/* Submission Content */}
                <div className="mt-4 rounded-xl border border-white/[0.04] bg-white/[0.02] p-4 text-xs leading-relaxed text-zinc-200">
                  <span className="mb-1 block text-[10px] uppercase tracking-wider text-zinc-500">
                    {t('teacher.studentAnswerLabel')}
                  </span>
                  <div className="whitespace-pre-wrap">{sub.content || t('teacher.noContent')}</div>

                  {sub.file_url && (
                    <div className="mt-3">
                      <a
                        href={sub.file_url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs text-[var(--accent-secondary)] underline hover:opacity-80"
                      >
                        {t('teacher.attachmentLink')}
                        <ExternalLink size={12} />
                      </a>
                    </div>
                  )}
                </div>

                {/* Teacher Feedback if Graded */}
                {sub.status === 'GRADED' && sub.feedback && (
                  <div className="mt-3 flex items-start gap-2.5 rounded-xl border border-emerald-500/10 bg-emerald-500/[0.03] p-3 text-xs text-zinc-300">
                    <MessageSquare size={14} className="mt-0.5 shrink-0 text-emerald-400" />
                    <div>
                      <span className="font-semibold text-emerald-400">{t('teacher.teacherFeedbackLabel')}</span>{' '}
                      {sub.feedback}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Grade Modal */}
        {selectedSub && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
            <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#121214] p-6 shadow-2xl">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-base font-semibold text-zinc-100">{t('teacher.gradeModalTitle')}</h3>
                  <p className="text-xs text-zinc-400">{t('teacher.answerOfStudent', { name: selectedSub.student_name })}</p>
                </div>
                <button
                  onClick={() => setSelectedSub(null)}
                  className="rounded-lg p-1 text-zinc-500 hover:text-zinc-300"
                >
                  <X size={18} />
                </button>
              </div>

              {gradeError && (
                <div className="mt-4 rounded-xl border border-red-500/20 bg-red-500/10 p-3 text-xs text-red-400">
                  {gradeError}
                </div>
              )}

              <form onSubmit={handleGradeSubmit} className="mt-4 space-y-4">
                <div>
                  <label className="block text-xs font-medium text-zinc-300">
                    {t('teacher.scoreInputLabel', { max: currentTask?.max_score ?? 100 })}
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={currentTask?.max_score ?? 100}
                    required
                    value={gradeScore}
                    onChange={(e) => setGradeScore(parseInt(e.target.value, 10) || 0)}
                    className="mt-1.5 w-full rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2.5 text-xs text-zinc-100 outline-none transition focus:border-[var(--accent-border)]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-300">
                    {t('teacher.feedbackLabel')}
                  </label>
                  <textarea
                    rows={4}
                    placeholder={t('teacher.feedbackPlaceholder')}
                    value={gradeFeedback}
                    onChange={(e) => setGradeFeedback(e.target.value)}
                    className="mt-1.5 w-full resize-none rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2.5 text-xs text-zinc-100 outline-none transition focus:border-[var(--accent-border)]"
                  />
                </div>

                <div className="flex items-center justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setSelectedSub(null)}
                    className="rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-xs font-medium text-zinc-300 hover:bg-white/10"
                  >
                    {t('teacher.cancel')}
                  </button>
                  <button
                    type="submit"
                    disabled={isSaving}
                    className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white shadow-lg transition hover:opacity-90 disabled:opacity-50"
                  >
                    {isSaving ? t('teacher.saving') : t('teacher.confirmGrade')}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
