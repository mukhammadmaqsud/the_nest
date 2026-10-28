import { formatNumber, t } from '@/i18n';
import { selectTodayFocus, useTimerStore } from '@/store/useTimerStore';

function duration(seconds: number) {
  const minutes = Math.max(0, Math.floor(seconds / 60));
  const hours = Math.floor(minutes / 60);
  return [hours ? `${formatNumber(hours)} ${t('hoursShort')}` : '', minutes % 60 || !hours ? `${formatNumber(minutes % 60)} ${t('minutesShort')}` : ''].filter(Boolean).join(' ');
}

export default function ProfileStudyActivity() {
  const history = useTimerStore(state => state.history);
  const dailyGoal = useTimerStore(state => state.dailyGoalMinutes);
  const { focusSeconds: todaySeconds } = useTimerStore(selectTodayFocus);
  const totalSeconds = history.reduce((sum, session) => sum + session.focusSeconds, 0);
  const progress = Math.min(100, Math.max(0, Math.round(todaySeconds / (dailyGoal * 60) * 100)));
  const goalProgress = `${duration(todaySeconds)} / ${duration(dailyGoal * 60)}`;

  return <section aria-label={t('profile.studyActivity')} className="profile-study-activity mt-4 rounded-2xl border border-white/[0.08] bg-[var(--ui-surface)] p-4 sm:px-6 sm:py-5">
    <dl className="grid grid-cols-[1.2fr_1fr] gap-5 sm:gap-8">
      <div className="min-w-0">
        <dt className="text-xs leading-5 text-zinc-400">{t('profile.totalStudyTime')}</dt>
        <dd className="mt-1 text-lg font-medium leading-7 tracking-tight text-zinc-100 tabular-nums sm:text-xl">{duration(totalSeconds)}</dd>
      </div>
      <div className="min-w-0">
        <dt className="text-xs leading-5 text-zinc-400">{t('profile.totalSessions')}</dt>
        <dd className="mt-1 text-lg font-medium leading-7 tracking-tight text-zinc-100 tabular-nums sm:text-xl">{t('profile.sessionCount', { count: formatNumber(history.length) })}</dd>
      </div>
    </dl>
    <div className="mt-4 border-t border-white/[0.06] pt-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-xs leading-5">
        <span className="text-zinc-400">{t('profile.todayGoal')}</span>
        <span className="text-zinc-300 tabular-nums">{goalProgress}</span>
      </div>
      <div role="progressbar" aria-label={t('profile.todayGoal')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress} aria-valuetext={goalProgress} className="mt-2 h-1 overflow-hidden rounded-full bg-white/[0.06]">
        <div className="h-full rounded-full bg-accent transition-[width] duration-200 motion-reduce:transition-none" style={{ width: `${progress}%` }} />
      </div>
    </div>
  </section>;
}
