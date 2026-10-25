import { t, formatDate, formatNumber } from '@/i18n';
import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import ContinueLearning from '@/modules/courses/ContinueLearning';
import RuddyIcon from '@/components/ui/RuddyIcon';
import { useAuthStore } from '@/store/useAuthStore';
import { useTimerStore, selectTodayFocus, localDay } from '@/store/useTimerStore';
import { useNorPadStore } from '@/store/useNorPadStore';
import { notebookColor } from '@/lib/notebookColors';
import './dashboard.css';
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
  if (!total) return `${formatNumber(0)} ${t('minutesShort')}`;
  if (minutes < 1) return `${formatNumber(total)} ${t('secondsShort')}`;
  return [minutes >= 60 ? `${formatNumber(Math.floor(minutes / 60))} ${t('hoursShort')}` : '', minutes % 60 ? `${formatNumber(minutes % 60)} ${t('minutesShort')}` : ''].filter(Boolean).join(' ');
}

// ─── Stat Card ───────────────────────────────────────────────────────────────

const StatCard: React.FC<StatCardProps> = ({ icon: Icon, label, value, sub }) => (
  <div className="home-stat">
    <p className="home-stat-label"><Icon size={15} strokeWidth={1.7} aria-hidden="true" />{label}</p>
    <p className="home-stat-value">{value}</p>
    {sub && <p className="home-stat-detail">{sub}</p>}
  </div>
);

// ─── Quick Action ─────────────────────────────────────────────────────────────

const QuickAction: React.FC<QuickActionProps> = ({ icon: Icon, label, description, onClick }) => (
  <button
    onClick={onClick}
    className="home-action group"
  >
    <div className="home-action-icon">
      <Icon
        size={18}
        className="text-zinc-400 group-hover:text-accent transition-colors duration-200"
        strokeWidth={1.8}
      />
    </div>
    <div className="flex-1 min-w-0">
      <p className="text-sm font-medium text-zinc-200 group-hover:text-zinc-100">{label}</p>
      <p className="mt-0.5 text-xs text-zinc-400 truncate">{description}</p>
    </div>
    <ArrowRight
      size={16}
      className="text-zinc-600 group-hover:text-accent group-hover:translate-x-0.5 transition-all duration-200 flex-shrink-0"
    />
  </button>
);

// ─── Dashboard ────────────────────────────────────────────────────────────────

const Dashboard: React.FC = () => {
  const navigate = useNavigate();
  const user = useAuthStore(state => state.user);
  const totals = useTimerStore(selectTodayFocus);
  const { dailyTotals, history, dailyGoalMinutes, settings } = useTimerStore();
  const notes = useNorPadStore(state => state.notes);
  const notebooks = useNorPadStore(state => state.notebooks);
  const minutes = Math.floor(totals.focusSeconds / 60);
  const completion = Math.min(100, Math.round(minutes / dailyGoalMinutes * 100));
  const recentTasks = history.slice(0, 3);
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
    <div className="home-page h-full overflow-y-auto scrollbar-thin">
    <div className="home-content">
      {/* ── Greeting ── */}
      <header className="home-greeting">
        <div className="min-w-0 max-w-full">
          <p className="text-sm text-zinc-400">{greeting}</p>
          <h1 className="app-page-title mt-1 font-semibold text-zinc-100 tracking-tight break-words">
            {user?.name.trim() || t('Learner')}
          </h1>
        </div>
        <time dateTime={localDay(now.getTime())}>{formatDate(now, { weekday: 'long', month: 'long', day: 'numeric' })}</time>
      </header>

      {/* ── Streak / Focus banner ── */}
      <section className="home-focus" aria-label={t("Today's Stats")}>
        <span className="home-focus-icon"><Flame size={23} strokeWidth={1.7} aria-hidden="true" /></span>
        <div className="home-focus-copy"><h2>{streak ? t('studyStreak', { count: streak }) : t('Start Focus Session')}</h2><p>{t('minutes', { count: settings.pomodoro / 60 })}</p></div>
        <Link to="/app/timer" aria-label={t('Timer')} className="app-button app-button-primary home-focus-start"><Timer size={17} aria-hidden="true" /><span>{t('Timer')}</span><ArrowRight size={15} aria-hidden="true" /></Link>
      </section>

      {/* ── Stats Grid ── */}
      <div>
        <h2 className="home-section-title mb-3">
          {t("Today's Stats")}
        </h2>
        <div className="home-stats">
          <StatCard icon={Timer}      label={t("Focus Time")}     value={studyDuration(totals.focusSeconds)} sub={t("focused today")} />
          <StatCard       icon={BookOpen}    label={t('Your notes')} value={formatNumber(notes.length)} sub="NorPad" />
          <StatCard       icon={TrendingUp}  label={t('Daily goal')} value={`${completion}%`} sub={t('minutes', { count: dailyGoalMinutes })} />
          <StatCard       icon={Clock}       label={t("Sessions")}       value={formatNumber(totals.completedSessions)} sub={t('today')} />
        </div>
      </div>

      <ContinueLearning />

      {/* ── Bottom two-col ── */}
      <div className="home-columns">
        {/* Quick Actions */}
        <div>
          <h2 className="home-section-title mb-3">
            {t("Quick Actions")}
          </h2>
          <div className="home-list">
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
            <QuickAction
              icon={RuddyIcon}
              label="RuddyAI"
              description={t('home.ruddyAction')}
              onClick={() => navigate('/app/ruddy')}
            />
          </div>
        </div>

        {/* Task List */}
        <div>
          <h2 className="home-section-title mb-3">
            {t('Recent study sessions')}
          </h2>
          <div className="home-list">
            {recentTasks.length === 0 && <p className="p-4 text-sm text-zinc-400">{t('No sessions yet')}</p>}
            {recentTasks.map(session => (
              <div key={session.id} className="home-session">
                <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-accent-soft" />
                <div className="min-w-0 flex-1"><p className="break-words text-sm text-zinc-300">{session.task}</p><p className="mt-1 text-xs leading-4 text-zinc-400">{formatDate(session.completedAt, { month: 'short', day: 'numeric' })}</p></div>
                <span className="home-session-duration"><Clock size={13} aria-hidden="true" />{studyDuration(session.focusSeconds)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <section aria-labelledby="home-recent-notes" className="pb-4">
        <div className="mb-3 flex items-center justify-between gap-3"><h2 id="home-recent-notes" className="home-section-title">{t('Recent notes')}</h2><Link to="/app/norpad" className="rounded-lg px-2 py-2 text-xs text-accent-soft focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-soft">{t('Open NorPad')}</Link></div>
        <div className="divide-y divide-white/[0.06] overflow-hidden rounded-2xl border border-white/[0.06] bg-zinc-900/40">
          {recentNotes.length ? recentNotes.map(note => { const book = notebooks.find(book => book.id === note.notebookId); return <Link key={note.id} to={`/app/norpad?note=${encodeURIComponent(note.id)}`} className="home-note" style={{ '--note-color': book ? notebookColor(book.id, book.color) : 'var(--ui-muted)' } as React.CSSProperties}><span className="home-note-icon"><NotebookPen aria-hidden="true" size={18} /></span><span className="min-w-0 flex-1"><span className="block truncate text-sm text-zinc-200">{note.title || t('Untitled')}</span>{book && <span className="mt-0.5 block truncate text-xs text-zinc-400">{book.title}</span>}</span><ArrowRight aria-hidden="true" size={15} className="shrink-0 text-zinc-500" /></Link>; }) : <p className="px-4 py-5 text-sm text-zinc-400">{t('home.notes.empty')}</p>}
        </div>
      </section>
    </div>
    </div>
  );
};

export default Dashboard;
