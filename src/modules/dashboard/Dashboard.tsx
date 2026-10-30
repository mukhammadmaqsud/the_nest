import { t, formatDate, formatNumber } from '@/i18n';
import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import ContinueLearning from '@/modules/courses/ContinueLearning';
import RuddyIcon from '@/components/ui/RuddyIcon';
import { useAuthStore } from '@/store/useAuthStore';
import { useTimerStore, selectTodayFocus, localDay } from '@/store/useTimerStore';
import { useNorPadStore } from '@/store/useNorPadStore';
import { inPageOrder } from '@/lib/noteOrder';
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

const StatCard: React.FC<StatCardProps> = ({ icon: Icon, label, value, sub, accent }) => (
  <div
    className={[
      'relative min-w-0 rounded-2xl p-4 md:p-5 border transition-colors duration-200 cursor-default',
      accent
        ? 'bg-accent-muted border-accent glow-accent-sm'
        : 'bg-zinc-900/60 border-white/[0.06] hover:border-white/10',
    ].join(' ')}
  >
    <div className={[
      'w-8 h-8 md:w-10 md:h-10 rounded-xl flex items-center justify-center mb-3 md:mb-4',
      accent ? 'bg-accent/20' : 'bg-white/5',
    ].join(' ')}>
      <Icon
        size={20}
        className={accent ? 'text-accent' : 'text-zinc-400'}
        strokeWidth={1.8}
      />
    </div>
    <p className="text-lg sm:text-2xl font-bold text-zinc-100 tracking-tight break-words">{value}</p>
    <p className="text-xs font-medium text-zinc-400 mt-0.5">{label}</p>
    {sub && <p className="text-[10px] text-zinc-600 mt-1">{sub}</p>}
  </div>
);

// ─── Quick Action ─────────────────────────────────────────────────────────────

const QuickAction: React.FC<QuickActionProps> = ({ icon: Icon, label, description, onClick }) => (
  <button
    onClick={onClick}
    className={[
      'motion-press group w-full flex items-center gap-4 rounded-xl p-4',
      'bg-zinc-900/40 border border-white/[0.05] hover:border-accent',
      'hover:bg-accent-muted transition-all duration-200 text-left',
    ].join(' ')}
  >
    <div className="w-9 h-9 rounded-lg bg-white/5 group-hover:bg-accent/20 flex items-center justify-center transition-colors duration-200 flex-shrink-0">
      <Icon
        size={18}
        className="text-zinc-400 group-hover:text-accent transition-colors duration-200"
        strokeWidth={1.8}
      />
    </div>
    <div className="flex-1 min-w-0">
      <p className="text-sm font-semibold text-zinc-200 group-hover:text-zinc-100">{label}</p>
      <p className="text-xs text-zinc-500 truncate">{description}</p>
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
  const offline = useAuthStore(state => state.offlineSession);
  const totals = useTimerStore(selectTodayFocus);
  const { dailyTotals, history, dailyGoalMinutes, settings } = useTimerStore();
  const notes = useNorPadStore(state => state.notes);
  const minutes = Math.floor(totals.focusSeconds / 60);
  const completion = Math.min(100, Math.round(minutes / dailyGoalMinutes * 100));
  const recentTasks = history.slice(0, 3);
  const orderedNotes = inPageOrder(notes).slice(0, 3);
  let streak = 0;
  const day = new Date();
  if (!dailyTotals[localDay(day.getTime())]?.completedSessions) day.setDate(day.getDate() - 1);
  while (dailyTotals[localDay(day.getTime())]?.completedSessions) { streak++; day.setDate(day.getDate() - 1); }
  const now = new Date();
  const hour = now.getHours();
  const greeting =
    hour < 12 ? t("Good morning") : hour < 18 ? t("Good afternoon") : t("Good evening");

  return (
    <div className="h-full overflow-y-auto scrollbar-thin px-4 py-5 md:p-6">
    <div className="max-w-5xl mx-auto space-y-5 md:space-y-8">
      {/* ── Greeting ── */}
      <div className="flex items-end justify-between flex-wrap gap-4">
        <div className="min-w-0 max-w-full">
          <p className="mb-2 text-xs font-medium text-accent-soft">{t('Dashboard')}</p>
          <p className="text-sm text-zinc-500">{greeting}</p>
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

      {/* ── Streak / Focus banner ── */}
      <div className="relative rounded-2xl overflow-hidden border border-accent bg-accent-muted theme-surface p-4 md:p-6">
        {/* Ambient glow orb */}
        <div
          className="absolute -top-10 -right-10 w-48 h-48 rounded-full opacity-20 blur-3xl pointer-events-none"
          style={{ background: 'var(--accent-hex)' }}
          aria-hidden
        />
        <div className="relative grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-3 md:flex md:gap-5 md:flex-wrap">
          <div className="w-11 h-11 md:w-14 md:h-14 rounded-2xl bg-accent/25 flex items-center justify-center glow-accent-sm flex-shrink-0">
            <Flame size={28} className="text-accent" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-base md:text-xl font-bold text-zinc-100">{t('studyStreak', { count: streak })}</p>
            <p className="text-xs md:text-sm leading-relaxed text-accent-soft mt-1">
              {t('Your progress comes from completed focus sessions.')}
            </p>
          </div>
          <div className="col-span-2 flex items-baseline justify-between gap-3 border-t border-white/10 pt-3 md:block md:border-0 md:pt-0 md:text-right flex-shrink-0">
            <p className="text-2xl md:text-3xl font-black text-accent">{formatNumber(totals.focusSeconds / 3600, { maximumFractionDigits: 1 })} {t('hoursShort')}</p>
            <p className="text-xs text-zinc-500">{t("focused today")}</p>
          </div>
        </div>
      </div>

      {/* ── Stats Grid ── */}
      <div>
        <h2 className="text-xs font-semibold text-zinc-500 uppercase tracking-widest mb-3">
          {t("Today's Stats")}
        </h2>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <StatCard accent icon={Timer}      label={t("Focus Time")}     value={`${Math.floor(minutes / 60)} ${t('hoursShort')} ${minutes % 60} ${t('minutesShort')}`} sub={t("focused today")} />
          <StatCard       icon={BookOpen}    label={t('Your notes')} value={formatNumber(notes.length)} sub="NorPad" />
          <StatCard       icon={TrendingUp}  label={t('Daily goal')} value={`${completion}%`} sub={t('minutes', { count: dailyGoalMinutes })} />
          <StatCard       icon={Clock}       label={t("Sessions")}       value={formatNumber(totals.completedSessions)} sub={t('today')} />
        </div>
      </div>

      {!offline && <ContinueLearning />}

      {/* ── Bottom two-col ── */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pb-4">
        {/* Quick Actions */}
        <div>
          <h2 className="text-xs font-semibold text-zinc-500 uppercase tracking-widest mb-3">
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
            {!offline && <QuickAction
              icon={RuddyIcon}
              label="RuddyAI"
              description={t('home.ruddyAction')}
              onClick={() => navigate('/app/ruddy')}
            />}
          </div>
        </div>

        {/* Task List */}
        <div>
          <h2 className="text-xs font-semibold text-zinc-500 uppercase tracking-widest mb-3">
            {t('Recent study sessions')}
          </h2>
          <div className="space-y-2">
            {recentTasks.length === 0 && <p className="rounded-xl border border-white/[0.06] bg-zinc-900/40 p-4 text-sm text-zinc-500">{t('No sessions yet')}</p>}
            {recentTasks.map(session => (
              <div key={session.id} className="flex min-h-[70px] items-start gap-3 rounded-xl border border-white/[0.06] bg-zinc-900/40 p-4">
                <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-accent-soft" />
                <div className="min-w-0 flex-1"><p className="break-words text-sm text-zinc-300">{session.task}</p><p className="mt-0.5 text-[11px] leading-[14px] text-zinc-500">{formatDate(session.completedAt, { month: 'short', day: 'numeric' })}</p></div>
                <span className="flex shrink-0 items-center gap-1.5 rounded-lg bg-accent-muted px-2 py-1 text-xs tabular-nums text-accent-soft"><Clock size={12} aria-hidden="true" />{studyDuration(session.focusSeconds)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <section aria-labelledby="home-recent-notes" className="pb-4">
        <div className="mb-3 flex items-center justify-between gap-3"><h2 id="home-recent-notes" className="text-xs font-semibold uppercase tracking-widest text-zinc-500">{t('home.yourPages')}</h2><Link to="/app/norpad" className="rounded-lg px-2 py-2 text-xs text-accent-soft focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-soft">{t('Open NorPad')}</Link></div>
        <div className="divide-y divide-white/[0.06] overflow-hidden rounded-2xl border border-white/[0.06] bg-zinc-900/40">
          {orderedNotes.length ? orderedNotes.map(note => <Link key={note.id} to={`/app/norpad?note=${encodeURIComponent(note.id)}`} className="flex min-w-0 items-center gap-3 px-4 py-4 transition-colors hover:bg-accent-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-accent-soft"><NotebookPen aria-hidden="true" size={17} className="shrink-0 text-zinc-500" /><span className="min-w-0 flex-1 truncate text-sm text-zinc-300">{note.title || t('Untitled')}</span><ArrowRight aria-hidden="true" size={15} className="shrink-0 text-zinc-500" /></Link>) : <p className="px-4 py-5 text-sm text-zinc-500">{t('home.notes.empty')}</p>}
        </div>
      </section>
    </div>
    </div>
  );
};

export default Dashboard;
