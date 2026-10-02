import { t, formatDate } from '@/i18n';
import { useTimerStore, selectTodayFocus } from '@/store/useTimerStore';
import ModeSelector from './ModeSelector';
import ProgressRing from './ProgressRing';
import TimerDigits from './TimerDigits';
import Controls from './Controls';
import { useState } from 'react';
import { Settings2, Check, ChevronDown, Target } from 'lucide-react';

export default function Timer() {
  const { mode, timeLeft, isRunning, hasStarted, pomodoroCount, settings, task, setTask, announcement, start } = useTimerStore();
  const totals = useTimerStore(selectTodayFocus);
  const { history, dailyGoalMinutes, setDailyGoal, updateSettings } = useTimerStore();
  const minutes = Math.floor(totals.focusSeconds / 60);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const showSettings = settingsOpen && !isRunning;
  const progress = Math.min(100, minutes / dailyGoalMinutes * 100);
  return <div className="relative isolate h-full overflow-y-auto bg-[#09090b] motion-safe:animate-in">
    <div aria-hidden="true" className={`pointer-events-none absolute inset-0 -z-10 transition-opacity duration-[2000ms] motion-reduce:transition-none ${isRunning ? 'opacity-100' : 'opacity-30'}`}>
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_42%,var(--accent-muted),transparent_65%)] motion-safe:animate-breathe" />
    </div>
    <div className="mx-auto flex min-h-full max-w-5xl flex-col items-center px-4 py-8 sm:px-10">
      <div className="mb-8 flex w-full items-center justify-between gap-4">
        <div><p className="text-[10px] uppercase tracking-[0.3em] text-accent-soft">{t("A little space for clarity")}</p><h1 className="mt-2 text-xl font-medium tracking-tight text-zinc-200">{t("Focus room")}<span className="text-accent-soft">.</span></h1></div>
        <button onClick={() => setSettingsOpen(value => !value)} disabled={isRunning} title={isRunning ? t("Pause your session to open settings") : t("Adjust your study rhythm")} aria-expanded={showSettings} aria-controls="focus-settings" className={`flex items-center gap-2 rounded-full border px-4 py-2 text-xs transition-all duration-300 ${showSettings ? 'border-accent bg-accent-muted text-accent-soft' : 'border-white/10 text-zinc-400 hover:border-accent hover:bg-accent-muted hover:text-accent-soft'}`}><Settings2 size={14} />{t('timerSummary', { focus: settings.pomodoro / 60, rest: settings.shortBreak / 60 })}<ChevronDown size={13} className={`transition-transform duration-500 ${showSettings ? 'rotate-180' : ''}`} /></button>
      </div>
      <ModeSelector />
      <div id="focus-settings" inert={!showSettings} className={`grid w-full transition-[grid-template-rows,opacity,margin] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${showSettings ? 'mt-6 grid-rows-[1fr] opacity-100' : 'mt-0 grid-rows-[0fr] opacity-0'}`}><div className="min-h-0 overflow-hidden">
      <section className="rounded-3xl border border-[var(--accent-border)] bg-[linear-gradient(135deg,var(--accent-muted),rgba(255,255,255,0.02))] p-5 sm:p-6">
        <div className="mb-5 flex items-center justify-between"><div><h2 className="text-sm font-medium text-zinc-200">{t("Design your rhythm")}</h2><p className="mt-1 text-xs text-zinc-500">{t("A study routine that works for you.")}</p></div><button onClick={() => setSettingsOpen(false)} className="flex items-center gap-1.5 rounded-full bg-accent px-3 py-2 text-xs font-medium text-white transition hover:brightness-110"><Check size={13} />{t("Done")}</button></div>
        <div className="grid gap-4 sm:grid-cols-4">
          <label className="text-xs text-zinc-500">{t("Daily goal (hours)")}<input type="number" min={0.25} max={16} step={0.25} value={dailyGoalMinutes / 60} onChange={e => { const value = Number(e.target.value); if (Number.isFinite(value)) setDailyGoal(value * 60); }} className="mt-2 w-full rounded-lg border border-white/10 bg-black/20 px-3 py-2 text-zinc-200" /></label>
          {(['pomodoro', 'shortBreak', 'longBreak'] as const).map(key => <label key={key} className="text-xs text-zinc-500">{key === 'pomodoro' ? t("Study (minutes)") : key === 'shortBreak' ? t("Short break (minutes)") : t("Long break (minutes)")}<input disabled={hasStarted} type="number" min={1} max={180} value={settings[key] / 60} onChange={e => updateSettings({ [key]: Number(e.target.value) * 60 })} className="mt-2 w-full rounded-lg border border-white/10 bg-black/20 px-3 py-2 text-zinc-200 disabled:opacity-40" /></label>)}
        </div>
        <div className="mt-4 flex flex-wrap gap-2">{[[15, 3], [25, 5], [45, 10], [50, 10]].map(([focus, rest]) => <button key={focus} disabled={hasStarted} onClick={() => updateSettings({ pomodoro: focus * 60, shortBreak: rest * 60 })} className="rounded-lg border border-white/10 px-3 py-1.5 text-xs text-zinc-400 transition hover:border-accent hover:text-accent-soft disabled:opacity-30">{t('timerPreset', { focus, rest })}</button>)}</div>
        {hasStarted && <p className="mt-4 text-xs text-accent-soft">{t("Finish or reset this session to change its rhythm.")}</p>}
      </section>
      </div></div>
      <form className="mt-7 w-full max-w-sm text-center" onSubmit={e => { e.preventDefault(); start(); }}>
        <label htmlFor="focus-intention" className="text-[10px] uppercase tracking-[0.2em] text-zinc-500">{mode !== 'pomodoro' ? t("Your next intention") : hasStarted ? t("Your only priority") : t("What are you focusing on?")}</label>
        {hasStarted && mode === 'pomodoro' ? <p className="mt-3 break-words text-base text-zinc-200">{task}</p> : <input id="focus-intention" value={task} onChange={e => setTask(e.target.value)} disabled={hasStarted} maxLength={160} placeholder={t("Give this moment a purpose…")} aria-describedby="intent-hint" className="mt-2 w-full rounded-xl border border-white/[0.08] bg-white/[0.025] px-4 py-3 text-center text-sm text-zinc-200 outline-none transition-colors placeholder:text-zinc-600 focus:border-accent disabled:opacity-50" />}
      </form>
      <div className="relative my-5 aspect-square w-full max-w-[360px]" key={mode}>
        <ProgressRing progress={timeLeft / settings[mode]} isRunning={isRunning} />
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <p className="mb-3 text-[9px] uppercase tracking-[0.3em] text-accent-soft">{isRunning ? mode === 'pomodoro' ? t("Deep focus") : t("Breathe slowly") : hasStarted ? t("On your time") : t("Make room for progress")}</p>
          <TimerDigits seconds={timeLeft} />
          <p className="mt-3 text-[10px] uppercase tracking-[0.2em] text-zinc-500">{mode === 'pomodoro' ? t("Stay with this moment") : t("Rest is part of the work")}</p>
        </div>
      </div>
      <Controls />
      <p id="intent-hint" className="mt-4 min-h-5 text-center text-xs text-zinc-500">{announcement || (mode === 'pomodoro' && !task.trim() ? t("Name your intention to begin.") : isRunning ? t("Nothing else needs you right now.") : hasStarted ? t("Take your time. Your place is saved.") : t("Ready when you are."))}</p>
      <div className="mt-5 flex items-center gap-2" aria-label={t('cycleProgress', { count: pomodoroCount })}>
        {Array.from({ length: 4 }, (_, i) => <span key={i} className={`h-1.5 w-5 rounded-full transition-colors duration-500 motion-reduce:transition-none ${i < pomodoroCount ? 'bg-accent' : 'bg-white/10'}`} />)}
        <span className="ml-2 text-[10px] text-zinc-500">{pomodoroCount >= 4 ? t("Long break earned") : t('untilLongBreak', { count: 4 - pomodoroCount })}</span>
      </div>
      <div className="mt-8 flex w-full max-w-sm justify-center gap-10 border-t border-white/[0.06] pt-5">
        <div><p className="text-[9px] uppercase tracking-[0.18em] text-zinc-500">{t("Today's focus")}</p><p className="mt-2 text-lg tabular-nums text-zinc-300">{Math.floor(minutes / 60)}<span className="mr-2 text-xs text-zinc-500">{t('hoursShort')}</span>{minutes % 60}<span className="text-xs text-zinc-500">{t('minutesShort')}</span></p></div>
        <div><p className="text-[9px] uppercase tracking-[0.18em] text-zinc-500">{t("Completed sessions")}</p><p className="mt-2 text-lg tabular-nums text-zinc-300">{totals.completedSessions}<span className="ml-2 text-xs text-zinc-500">{t("today")}</span></p></div>
      </div>
      <div className="mt-6 w-full max-w-md rounded-2xl border border-[var(--accent-border)] bg-accent-muted px-5 py-4"><div className="flex items-center justify-between text-xs"><span className="flex items-center gap-2 text-accent-soft"><Target size={14} />{t("Today's intention")}</span><span className="tabular-nums text-zinc-300">{t('goalProgress', { done: minutes, goal: dailyGoalMinutes })}</span></div><div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/5"><div className="h-full rounded-full bg-accent shadow-[0_0_12px_var(--accent-glow)] transition-[width] duration-700 ease-out" style={{ width: `${progress}%` }} /></div></div>
      <section className="mt-8 w-full border-t border-white/[0.06] pt-6"><h2 className="text-sm font-medium text-zinc-200">{t("Study history")}</h2><p className="mt-2 text-xs text-zinc-500">{t("Only completed study sessions count towards your goal. Breaks and skipped sessions do not.")}</p>{history.length === 0 ? <p className="mt-6 text-sm text-zinc-600">{t("Your first focused session starts your story.")}</p> : <div className="mt-4 space-y-2">{history.slice(0, 50).map(session => <div key={session.id} className="flex items-center justify-between gap-4 rounded-xl border border-white/5 bg-white/[0.02] px-4 py-3"><div><p className="text-sm text-zinc-300">{session.task}</p><p className="mt-1 text-[10px] text-zinc-600">{formatDate(session.completedAt, { dateStyle: 'medium', timeStyle: 'short' })}</p></div><span className="shrink-0 text-xs tabular-nums text-accent-soft">{t('minutes', { count: Math.round(session.focusSeconds / 60) })}</span></div>)}</div>}</section>
    </div>
  </div>;
}
