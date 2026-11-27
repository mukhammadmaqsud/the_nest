import { useEffect, useState } from 'react';
import { formatDate, t } from '@/i18n';
import { Link } from 'react-router-dom';
import {
  Users,
  Layers,
  Clock,
  TrendingUp,
  Plus,
  ArrowRight,
  BookOpenCheck,
  CheckCircle2,
  Inbox,
  UserPlus,
  RefreshCw,
} from 'lucide-react';
import { useAuthStore } from '@/store/useAuthStore';
import { useTeacherStore } from '@/store/useTeacherStore';
import { teacherApi } from '@/services/teacherApi';

export default function TeacherDashboard() {
  const user = useAuthStore((state) => state.user);
  const { dashboardData, groups, isLoading, loadDashboard, loadGroups } = useTeacherStore();
  const [pendingRequests, setPendingRequests] = useState<number | null>(null);

  useEffect(() => {
    void loadDashboard();
    void loadGroups();
  }, [loadDashboard, loadGroups]);

  useEffect(() => {
    let active = true;
    Promise.all([teacherApi.getCourseApplications(), teacherApi.getGroupRequests()])
      .then(([applications, requests]) => {
        if (active) setPendingRequests(applications.items.length + requests.length);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const kpis = dashboardData?.kpis ?? {
    total_students: 0,
    active_groups: groups.filter((g) => g.status === 'ACTIVE').length,
    pending_submissions: 0,
    avg_completion_rate: 0,
  };

  const recentActivity = dashboardData?.recent_activity ?? [];

  return (
    <div className="h-full overflow-y-auto bg-[var(--theme-canvas)] px-4 py-6 sm:px-8 sm:py-8 lg:px-12">
      <div className="mx-auto max-w-6xl space-y-8">
        {/* Header */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-[var(--accent-secondary)]">
              {t('teacher.workspaceTitle')}
            </p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-zinc-100 sm:text-3xl">
              {t('teacher.welcome', { name: user?.name || t('teacher.defaultName') })}
            </h1>
            <p className="mt-1 text-sm text-zinc-400">
              {t('teacher.subtitle')}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              to="/teacher/requests"
              className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2 text-xs font-medium text-zinc-300 transition hover:bg-white/[0.08]"
            >
              <Inbox size={14} />
              {t('teacher.requestsTitle')}
              {!!pendingRequests && (
                <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-400">
                  {pendingRequests}
                </span>
              )}
            </Link>
            <button
              onClick={() => {
                void loadDashboard();
                void loadGroups();
              }}
              disabled={isLoading}
              className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2 text-xs font-medium text-zinc-300 transition hover:bg-white/[0.08]"
            >
              <RefreshCw size={14} className={isLoading ? 'animate-spin' : ''} />
              {t('teacher.refresh')}
            </button>
            <Link
              to="/teacher/groups"
              className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white shadow-lg shadow-[var(--accent-glow)] transition hover:opacity-90"
            >
              <Plus size={15} />
              {t('teacher.newGroup')}
            </Link>
          </div>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {/* Total Students */}
          <div className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-5 backdrop-blur-sm transition hover:border-white/15">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-zinc-400">{t('teacher.totalStudents')}</span>
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-400">
                <Users size={18} />
              </div>
            </div>
            <div className="mt-4">
              <span className="text-3xl font-bold tracking-tight text-zinc-100">
                {kpis.total_students}
              </span>
              <span className="ml-1 text-xs text-zinc-500">{t('teacher.activeStudentsSuffix')}</span>
            </div>
          </div>

          {/* Active Groups */}
          <div className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-5 backdrop-blur-sm transition hover:border-white/15">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-zinc-400">{t('teacher.activeGroups')}</span>
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-500/10 text-blue-400">
                <Layers size={18} />
              </div>
            </div>
            <div className="mt-4">
              <span className="text-3xl font-bold tracking-tight text-zinc-100">
                {kpis.active_groups}
              </span>
              <span className="ml-1 text-xs text-zinc-500">{t('teacher.groupsSuffix')}</span>
            </div>
          </div>

          {/* Pending Submissions */}
          <div className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-5 backdrop-blur-sm transition hover:border-white/15">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-zinc-400">{t('teacher.pendingSubmissions')}</span>
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/10 text-amber-400">
                <Clock size={18} />
              </div>
            </div>
            <div className="mt-4">
              <span className="text-3xl font-bold tracking-tight text-zinc-100">
                {kpis.pending_submissions}
              </span>
              <span className="ml-1 text-xs text-zinc-500">{t('teacher.pendingSuffix')}</span>
            </div>
          </div>

          {/* Completion Rate */}
          <div className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-5 backdrop-blur-sm transition hover:border-white/15">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-zinc-400">{t('teacher.avgCompletion')}</span>
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--accent-muted)] text-[var(--accent-secondary)]">
                <TrendingUp size={18} />
              </div>
            </div>
            <div className="mt-4">
              <span className="text-3xl font-bold tracking-tight text-zinc-100">
                {kpis.avg_completion_rate}%
              </span>
              <span className="ml-1 text-xs text-zinc-500">{t('teacher.completionSuffix')}</span>
            </div>
          </div>
        </div>

        {/* Main Grid: Groups & Activity */}
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
          {/* Active Groups Preview */}
          <div className="space-y-4 lg:col-span-2">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-zinc-100">{t('teacher.myGroups')}</h2>
              <Link
                to="/teacher/groups"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--accent-secondary)] transition hover:underline"
              >
                {t('teacher.viewAll')}
                <ArrowRight size={14} />
              </Link>
            </div>

            {groups.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-white/10 p-8 text-center">
                <p className="text-sm text-zinc-400">{t('teacher.noGroups')}</p>
                <Link
                  to="/teacher/groups"
                  className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white"
                >
                  <Plus size={15} />
                  {t('teacher.createFirstGroup')}
                </Link>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                {groups.slice(0, 4).map((group) => (
                  <Link
                    key={group.id}
                    to={`/teacher/groups/${group.id}`}
                    className="group relative flex flex-col justify-between rounded-2xl border border-white/[0.08] bg-white/[0.025] p-5 transition hover:border-[var(--accent-border)] hover:bg-white/[0.04]"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-base font-semibold text-zinc-100 group-hover:text-[var(--accent-text)]">
                          {group.name}
                        </h3>
                        <span className="rounded-md border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] font-mono font-medium text-zinc-300">
                          {group.invite_code}
                        </span>
                      </div>
                      {group.description && (
                        <p className="mt-2 line-clamp-2 text-xs leading-5 text-zinc-400">
                          {group.description}
                        </p>
                      )}
                    </div>
                    <div className="mt-5 flex items-center justify-between border-t border-white/[0.06] pt-3 text-xs text-zinc-500">
                      <span>{t('teacher.studentCount', { count: group.students_count })}</span>
                      <span>{t('teacher.taskCount', { count: group.tasks_count })}</span>
                    </div>
                  </Link>
                ))}
              </div>
            )}

            {/* Quick Link to Courses */}
            <div className="mt-6 rounded-2xl border border-white/[0.08] bg-gradient-to-r from-white/[0.02] to-transparent p-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-zinc-200">{t('teacher.courseEditorTitle')}</h3>
                  <p className="mt-1 text-xs text-zinc-400">
                    {t('teacher.courseEditorHint')}
                  </p>
                </div>
                <Link
                  to="/teacher/courses"
                  className="inline-flex shrink-0 items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-xs font-medium text-zinc-200 transition hover:bg-white/10"
                >
                  <BookOpenCheck size={16} />
                  {t('teacher.openCourses')}
                </Link>
              </div>
            </div>
          </div>

          {/* Recent Activity Feed */}
          <div className="space-y-4">
            <h2 className="text-base font-semibold text-zinc-100">{t('teacher.recentActivity')}</h2>

            <div className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-5">
              {recentActivity.length === 0 ? (
                <div className="py-8 text-center text-xs text-zinc-500">
                  {t('teacher.noActivity')}
                </div>
              ) : (
                <div className="space-y-4">
                  {recentActivity.map((act) => (
                    <div key={act.id} className="flex items-start gap-3 border-b border-white/[0.04] pb-3 last:border-b-0 last:pb-0">
                      <div
                        className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                          act.type === 'submission'
                            ? 'bg-amber-500/10 text-amber-400'
                            : 'bg-emerald-500/10 text-emerald-400'
                        }`}
                      >
                        {act.type === 'submission' ? (
                          <CheckCircle2 size={14} />
                        ) : (
                          <UserPlus size={14} />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-medium text-zinc-200">{act.title}</p>
                        <p className="truncate text-[11px] text-zinc-500">{act.subtitle}</p>
                        <p className="mt-1 text-[10px] text-zinc-600">
                          {formatDate(act.timestamp, {
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
