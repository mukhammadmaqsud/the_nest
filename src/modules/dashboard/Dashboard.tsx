import { t, formatDate, formatNumber } from '@/i18n';
import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '@/store/useAuthStore';
import { useTimerStore, selectTodayFocus, localDay } from '@/store/useTimerStore';
import { useNestPadStore } from '@/store/useNestPadStore';
import {
  BookOpen,
  Timer,
  Bot,
  TrendingUp,
  Flame,
  Clock,
  ArrowRight,
  Sparkles,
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

// ─── Stat Card ───────────────────────────────────────────────────────────────

const StatCard: React.FC<StatCardProps> = ({ icon: Icon, label, value, sub, accent }) => (
  <div
    className={[
      'relative min-w-0 rounded-2xl p-4 md:p-5 border transition-all duration-200 md:hover:scale-[1.02] cursor-default',
      accent
        ? 'bg-accent-muted border-accent glow-accent-sm'
        : 'bg-zinc-900/60 border-white/[0.06] hover:border-white/10',
    ].join(' ')}
  >
    <div className={[
      'w-10 h-10 rounded-xl flex items-center justify-center mb-4',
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
  const totals = useTimerStore(selectTodayFocus);
  const { dailyTotals, history, dailyGoalMinutes, settings } = useTimerStore();
  const notes = useNestPadStore(state => state.notes);
  const minutes = Math.floor(totals.focusSeconds / 60);
  const completion = Math.min(100, Math.round(minutes / dailyGoalMinutes * 100));
  const recentTasks = history.slice(0, 4).map(session => ({ label: session.task, done: true }));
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
    <div className="motion-stagger max-w-5xl mx-auto space-y-6 md:space-y-8">
      {/* ── Greeting ── */}
      <div className="flex items-end justify-between flex-wrap gap-4">
        <div className="min-w-0 max-w-full">
          <div className="flex items-center gap-2 mb-1">
            <Sparkles size={14} className="text-accent" />
            <span className="text-xs text-zinc-500 tracking-widest uppercase">{t("Dashboard")}</span>
          </div>
          <h1 className="text-2xl md:text-3xl font-bold text-zinc-100 tracking-tight break-words">
            {t('greetingName', { greeting, name: user?.name ?? t('Learner') })}{' '}
            <span className="text-accent-soft">✦</span>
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
      <div className="relative rounded-2xl overflow-hidden border border-accent bg-accent-muted theme-surface p-5 md:p-6">
        {/* Ambient glow orb */}
        <div
          className="absolute -top-10 -right-10 w-48 h-48 rounded-full opacity-20 blur-3xl pointer-events-none"
          style={{ background: 'var(--accent-hex)' }}
          aria-hidden
        />
        <div className="relative grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-4 md:flex md:gap-5 md:flex-wrap">
          <div className="w-11 h-11 md:w-14 md:h-14 rounded-2xl bg-accent/25 flex items-center justify-center glow-accent-sm flex-shrink-0">
            <Flame size={28} className="text-accent" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-base md:text-xl font-bold text-zinc-100">{t('studyStreak', { count: streak })}</p>
            <p className="text-xs md:text-sm leading-relaxed text-accent-soft mt-1">
              {t('Your progress comes from completed focus sessions.')}
            </p>
          </div>
          <div className="col-span-2 flex items-baseline justify-between gap-3 border-t border-white/10 pt-4 md:block md:border-0 md:pt-0 md:text-right flex-shrink-0">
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
          <StatCard       icon={BookOpen}    label={t('Your notes')} value={formatNumber(notes.length)} sub="NestPad" />
          <StatCard       icon={TrendingUp}  label={t('Daily goal')} value={`${completion}%`} sub={t('minutes', { count: dailyGoalMinutes })} />
          <StatCard       icon={Clock}       label={t("Sessions")}       value={formatNumber(totals.completedSessions)} sub={t('today')} />
        </div>
      </div>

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
              onClick={() => navigate('/timer')}
            />
            <QuickAction
              icon={NotebookPen}
              label={t("Open NestPad")}
              description={t("Continue your last note")}
              onClick={() => navigate('/nestpad')}
            />
            <QuickAction
              icon={Bot}
              label={t("Ask AI Mentor")}
              description={t("Get instant explanations")}
              onClick={() => navigate('/ai-mentor')}
            />
          </div>
        </div>

        {/* Task List */}
        <div>
          <h2 className="text-xs font-semibold text-zinc-500 uppercase tracking-widest mb-3">
            {t('Recent study sessions')}
          </h2>
          <div className="bg-zinc-900/40 border border-white/[0.06] rounded-2xl p-4 space-y-3">
            {recentTasks.length === 0 && <p className="text-sm text-zinc-500">{t('No sessions yet')}</p>}
            {recentTasks.map((task, i) => (
              <div key={i} className="flex items-start gap-3 group cursor-default">
                <CheckCircle2
                  size={16}
                  className={[
                    'mt-0.5 flex-shrink-0 transition-colors',
                    task.done
                      ? 'text-accent'
                      : 'text-zinc-700 group-hover:text-zinc-500',
                  ].join(' ')}
                  strokeWidth={task.done ? 2.5 : 1.5}
                />
                <span
                  className={[
                    'text-sm',
                    task.done ? 'text-zinc-500 line-through' : 'text-zinc-300',
                  ].join(' ')}
                >
                  {task.label}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
    </div>
  );
};

export default Dashboard;
