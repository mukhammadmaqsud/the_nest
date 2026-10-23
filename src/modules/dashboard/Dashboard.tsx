import { t, formatDate, formatNumber } from '@/i18n';
import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import ContinueLearning from '@/modules/courses/ContinueLearning';
import { useAuthStore } from '@/store/useAuthStore';
import { useTimerStore, selectTodayFocus, localDay } from '@/store/useTimerStore';
import { useNorPadStore } from '@/store/useNorPadStore';
import {
  BookOpen,
  Timer,
  TrendingUp,
  Flame,
  Clock,
  ArrowRight,
  CheckCircle2,
  NotebookPen,
} from 'lucide-react';

// ─── Types ──────────────────────────────────────────────────────────────────

interface StatCardProps {
  icon: React.ElementType;
  label: string;
  value: string;
  sub?: string;
  accent?: boolean;
}

interface QuickActionProps {
  icon: React.ElementType;
  label: string;
  description: string;
  onClick?: () => void;
}

function studyDuration(seconds: number) {
  const total = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(total / 60);
  if (minutes < 1) return `${formatNumber(total)} ${t('secondsShort')}`;
  return [minutes >= 60 ? `${formatNumber(Math.floor(minutes / 60))} ${t('hoursShort')}` : '', minutes % 60 ? `${formatNumber(minutes % 60)} ${t('minutesShort')}` : ''].filter(Boolean).join(' ');
}

// ─── Stat Card ───────────────────────────────────────────────────────────────

const StatCard: React.FC<StatCardProps> = ({ icon: Icon, label, value, sub }) => (
  <div className="dashboard-stat"><p className="flex items-center gap-2 text-xs text-zinc-400"><Icon size={15} strokeWidth={1.7} />{label}</p><p className="mt-3 text-xl font-medium tracking-tight text-zinc-100 sm:text-2xl">{value}</p>{sub && <p className="mt-1 text-xs text-zinc-500">{sub}</p>}</div>
);

const QuickAction: React.FC<QuickActionProps> = ({ icon: Icon, label, description, onClick }) => (
  <button onClick={onClick} className="dashboard-quick-action"><Icon size={19} className="shrink-0 text-zinc-400" strokeWidth={1.7} /><span className="min-w-0 flex-1"><span className="block text-sm font-medium text-zinc-200">{label}</span><span className="mt-1 block text-xs text-zinc-500">{description}</span></span><ArrowRight size={16} className="text-zinc-500" /></button>
);

// ─── Dashboard ────────────────────────────────────────────────────────────────

const Dashboard: React.FC = () => {
  const navigate = useNavigate();
  const user = useAuthStore(state => state.user);
  const totals = useTimerStore(selectTodayFocus);
  const { dailyTotals, history, dailyGoalMinutes, settings } = useTimerStore();
  const notes = useNorPadStore(state => state.notes);
  const minutes = Math.floor(totals.focusSeconds / 60);
  const completion = Math.min(100, Math.round(minutes / dailyGoalMinutes * 100));
  const recentTasks = history.slice(0, 4);
  const recentNotes = [...notes].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 3);
  let streak = 0;
  const day = new Date();
  if (!dailyTotals[localDay(day.getTime())]?.completedSessions) day.setDate(day.getDate() - 1);
  while (dailyTotals[localDay(day.getTime())]?.completedSessions) { streak++; day.setDate(day.getDate() - 1); }
  const now = new Date();
  const hour = now.getHours();
  const greeting =
    hour < 12 ? t("Good morning") : hour < 18 ? t("Good afternoon") : t("Good evening");

  return (
    <div className="h-full overflow-y-auto scrollbar-thin">
    <div className="app-page space-y-7">
      {/* ── Greeting ── */}
      <div className="flex items-end justify-between flex-wrap gap-4">
        <div className="min-w-0 max-w-full">
          <p className="mb-1 text-sm text-zinc-400">{greeting}</p>
          <h1 className="app-page-title mt-1 font-semibold text-zinc-100 tracking-tight break-words">
            {user?.name.trim() || t('Learner')}
          </h1>
          <p className="text-zinc-500 text-sm mt-1">
            {formatDate(now, {
              weekday: 'long',
              month: 'long',
              day: 'numeric',
            })}
          </p>
        </div>

      </div>

      <div className="study-summary"><Flame size={21} className="shrink-0 text-accent-soft" /><div className="min-w-0"><p className="text-sm font-medium">{t('studyStreak', { count: streak })}</p><p className="mt-1 text-xs leading-6 text-zinc-400">{t('Your progress comes from completed focus sessions.')}</p></div><Link to="/app/timer" className="app-button app-button-primary ml-auto shrink-0">{t('Timer')}</Link></div>

      {/* ── Stats Grid ── */}
      <div>
        <h2 className="app-section-title mb-3">
          {t("Today's Stats")}
        </h2>
        <div className="dashboard-stats">
          <StatCard accent icon={Timer}      label={t("Focus Time")}     value={`${Math.floor(minutes / 60)} ${t('hoursShort')} ${minutes % 60} ${t('minutesShort')}`} sub={t("focused today")} />
          <StatCard       icon={BookOpen}    label={t('Your notes')} value={formatNumber(notes.length)} sub="NorPad" />
          <StatCard       icon={TrendingUp}  label={t('Daily goal')} value={`${completion}%`} sub={t('minutes', { count: dailyGoalMinutes })} />
          <StatCard       icon={Clock}       label={t("Sessions")}       value={formatNumber(totals.completedSessions)} sub={t('today')} />
        </div>
      </div>

      <ContinueLearning />

      {/* ── Bottom two-col ── */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pb-4">
        {/* Quick Actions */}
        <div>
          <h2 className="app-section-title mb-3">
            {t("Quick Actions")}
          </h2>
          <div className="space-y-2">
            <QuickAction
              icon={Timer}
              label={t("Start Focus Session")}
              description={t('minutes', { count: settings.pomodoro / 60 })}
              onClick={() => navigate('/app/timer')}
            />
            <QuickAction
              icon={NotebookPen}
              label={t("Open NorPad")}
              description={t("Continue your last note")}
              onClick={() => navigate('/app/norpad')}
            />
          </div>
        </div>

        {/* Task List */}
        <div>
          <h2 className="app-section-title mb-3">
            {t('Recent study sessions')}
          </h2>
          <div className="divide-y divide-white/[0.08]">
            {recentTasks.length === 0 && <p className="text-sm text-zinc-500">{t('No sessions yet')}</p>}
            {recentTasks.map(session => (
              <div key={session.id} className="flex items-start gap-3 py-3">
                <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-accent-soft" />
                <div className="min-w-0 flex-1"><p className="break-words text-sm text-zinc-300">{session.task}</p><p className="mt-1 text-[11px] text-zinc-500">{formatDate(session.completedAt, { month: 'short', day: 'numeric' })}</p></div>
                <span className="flex shrink-0 items-center gap-1.5 px-1 py-1 text-xs tabular-nums text-zinc-300"><Clock size={12} aria-hidden="true" />{studyDuration(session.focusSeconds)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <section aria-labelledby="home-recent-notes" className="pb-4">
        <div className="mb-3 flex items-center justify-between gap-3"><h2 id="home-recent-notes" className="app-section-title">{t('Recent notes')}</h2><Link to="/app/norpad" className="rounded-lg px-2 py-2 text-xs text-accent-soft focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-soft">{t('Open NorPad')}</Link></div>
        <div className="divide-y divide-white/[0.08] border-y border-white/[0.08]">
          {recentNotes.length ? recentNotes.map(note => <Link key={note.id} to={`/app/norpad?note=${encodeURIComponent(note.id)}`} className="flex min-w-0 items-center gap-3 px-1 py-4 transition-colors hover:bg-white/[0.03] focus-visible:outline focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-accent-soft"><NotebookPen aria-hidden="true" size={17} className="shrink-0 text-zinc-500" /><span className="min-w-0 flex-1 truncate text-sm text-zinc-300">{note.title || t('Untitled')}</span><ArrowRight aria-hidden="true" size={15} className="shrink-0 text-zinc-500" /></Link>) : <p className="px-4 py-5 text-sm text-zinc-500">{t('home.notes.empty')}</p>}
        </div>
      </section>
    </div>
    </div>
  );
};

export default Dashboard;
