import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, ArrowLeft, BookOpen, Inbox, RefreshCw, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { formatDate, t } from '@/i18n';
import {
  teacherApi,
  type CourseApplicationItem,
  type GroupRequestItem,
} from '@/services/teacherApi';

export default function TeacherRequests() {
  const [applications, setApplications] = useState<CourseApplicationItem[] | null>(null);
  const [requests, setRequests] = useState<GroupRequestItem[] | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    void Promise.all([teacherApi.getCourseApplications(), teacherApi.getGroupRequests()])
      .then(([apps, groups]) => {
        setError('');
        setApplications(apps.items);
        setRequests(groups);
      })
      .catch(() => setError(t('teacher.requestsLoadFailed')));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const decide = async (
    key: string,
    run: () => Promise<unknown>,
    drop: () => void,
  ) => {
    setBusyId(key);
    setError('');
    try {
      await run();
      drop();
    } catch {
      setError(t('teacher.requestsDecisionFailed'));
    } finally {
      setBusyId(null);
    }
  };

  const loading = applications === null || requests === null;
  const empty = !loading && !applications.length && !requests.length;

  return (
    <div className="h-full overflow-y-auto bg-[var(--theme-canvas)] px-4 py-6 sm:px-8 sm:py-8 lg:px-12">
      <div className="mx-auto max-w-6xl space-y-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <Link
              to="/teacher"
              className="mb-3 inline-flex min-h-10 items-center gap-2 text-xs text-zinc-400 transition hover:text-zinc-200"
            >
              <ArrowLeft size={15} />
              {t('teacher.backToDashboard')}
            </Link>
            <h1 className="text-2xl font-bold tracking-tight text-zinc-100">
              {t('teacher.requestsTitle')}
            </h1>
            <p className="mt-1 text-sm text-zinc-400">{t('teacher.requestsSubtitle')}</p>
          </div>
          <button
            type="button"
            onClick={load}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2 text-xs font-medium text-zinc-300 transition hover:bg-white/[0.08]"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            {t('teacher.refresh')}
          </button>
        </div>

        {error && (
          <p className="flex items-center gap-2 rounded-xl border border-red-500/25 bg-red-500/10 px-4 py-3 text-sm text-red-300">
            <AlertCircle size={16} />
            {error}
          </p>
        )}

        {loading && (
          <div className="grid gap-4 lg:grid-cols-2">
            {[0, 1].map((column) => (
              <div key={column} className="space-y-3">
                {[0, 1].map((row) => (
                  <div key={row} className="h-28 animate-pulse rounded-2xl border border-white/[0.06] bg-white/[0.02]" />
                ))}
              </div>
            ))}
          </div>
        )}

        {empty && (
          <div className="rounded-2xl border border-dashed border-white/10 px-6 py-14 text-center">
            <Inbox size={26} className="mx-auto mb-3 text-zinc-500" />
            <p className="text-sm text-zinc-400">{t('teacher.requestsEmpty')}</p>
          </div>
        )}

        {!loading && !empty && (
          <div className="grid items-start gap-8 lg:grid-cols-2">
            <section className="space-y-4">
              <h2 className="flex items-center gap-2 text-base font-semibold text-zinc-100">
                <BookOpen size={17} className="text-[var(--accent-secondary)]" />
                {t('teacher.courseApplications')}
                <span className="rounded-md bg-white/5 px-2 py-0.5 text-[11px] font-medium text-zinc-400">
                  {applications.length}
                </span>
              </h2>
              {applications.length === 0 ? (
                <p className="rounded-2xl border border-white/[0.07] bg-white/[0.02] px-5 py-6 text-center text-xs text-zinc-500">
                  {t('teacher.courseApplicationsEmpty')}
                </p>
              ) : (
                <ul className="space-y-3">
                  {applications.map((item) => (
                    <li
                      key={item.id}
                      className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-5"
                    >
                      <p className="text-sm font-medium text-zinc-100">
                        {item.applicant.name || item.applicant.nickname}
                      </p>
                      <p className="mt-0.5 text-xs text-zinc-400">
                        {t('teacher.appliedToCourse', { course: item.course.title })}
                      </p>
                      {item.note && (
                        <p className="mt-3 rounded-xl border border-white/[0.07] bg-white/[0.03] px-3 py-2 text-xs leading-5 text-zinc-300">
                          {item.note}
                        </p>
                      )}
                      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                        <span className="text-[11px] text-zinc-600">
                          {formatDate(item.createdAt, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                        </span>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            disabled={busyId === `course-${item.id}`}
                            onClick={() =>
                              void decide(
                                `course-${item.id}`,
                                () => teacherApi.decideCourseApplication(item.id, 'REJECTED'),
                                () => setApplications((rows) => (rows ?? []).filter((row) => row.id !== item.id)),
                              )
                            }
                            className="rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-1.5 text-xs font-medium text-zinc-300 transition hover:bg-white/10 disabled:opacity-50"
                          >
                            {t('teacher.requestReject')}
                          </button>
                          <button
                            type="button"
                            disabled={busyId === `course-${item.id}`}
                            onClick={() =>
                              void decide(
                                `course-${item.id}`,
                                () => teacherApi.decideCourseApplication(item.id, 'APPROVED'),
                                () => setApplications((rows) => (rows ?? []).filter((row) => row.id !== item.id)),
                              )
                            }
                            className="rounded-xl bg-[var(--accent)] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:opacity-90 disabled:opacity-50"
                          >
                            {busyId === `course-${item.id}` ? t('teacher.refresh') : t('teacher.requestApprove')}
                          </button>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="space-y-4">
              <h2 className="flex items-center gap-2 text-base font-semibold text-zinc-100">
                <Users size={17} className="text-[var(--accent-secondary)]" />
                {t('teacher.classRequests')}
                <span className="rounded-md bg-white/5 px-2 py-0.5 text-[11px] font-medium text-zinc-400">
                  {requests.length}
                </span>
              </h2>
              {requests.length === 0 ? (
                <p className="rounded-2xl border border-white/[0.07] bg-white/[0.02] px-5 py-6 text-center text-xs text-zinc-500">
                  {t('teacher.classRequestsEmpty')}
                </p>
              ) : (
                <ul className="space-y-3">
                  {requests.map((item) => (
                    <li
                      key={item.id}
                      className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-5"
                    >
                      <div className="flex items-center gap-3">
                        {item.avatar ? (
                          <img src={item.avatar} alt="" referrerPolicy="no-referrer" className="h-9 w-9 shrink-0 rounded-full object-cover" />
                        ) : (
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--accent-muted)] text-xs font-semibold text-[var(--accent-text)]">
                            {(item.name || item.nickname || '?').slice(0, 1).toUpperCase()}
                          </span>
                        )}
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-zinc-100">{item.name || item.nickname}</p>
                          <p className="truncate text-xs text-zinc-400">
                            {t('teacher.requestedToJoinClass', { group: item.group_name })}
                          </p>
                        </div>
                      </div>
                      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                        <span className="text-[11px] text-zinc-600">
                          {formatDate(item.joined_at, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                        </span>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            disabled={busyId === `group-${item.id}`}
                            onClick={() =>
                              void decide(
                                `group-${item.id}`,
                                () => teacherApi.decideGroupRequest(item.id, 'REJECT'),
                                () => setRequests((rows) => (rows ?? []).filter((row) => row.id !== item.id)),
                              )
                            }
                            className="rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-1.5 text-xs font-medium text-zinc-300 transition hover:bg-white/10 disabled:opacity-50"
                          >
                            {t('teacher.requestReject')}
                          </button>
                          <button
                            type="button"
                            disabled={busyId === `group-${item.id}`}
                            onClick={() =>
                              void decide(
                                `group-${item.id}`,
                                () => teacherApi.decideGroupRequest(item.id, 'APPROVE'),
                                () => setRequests((rows) => (rows ?? []).filter((row) => row.id !== item.id)),
                              )
                            }
                            className="rounded-xl bg-[var(--accent)] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:opacity-90 disabled:opacity-50"
                          >
                            {t('teacher.requestApprove')}
                          </button>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
