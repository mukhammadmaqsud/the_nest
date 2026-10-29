import { t, formatDate } from '@/i18n';
import { useTimerStore, selectTodayFocus } from '@/store/useTimerStore';
import ModeSelector from './ModeSelector';
import ProgressRing from './ProgressRing';
import TimerDigits from './TimerDigits';
import Controls from './Controls';
import DailyGoal from './DailyGoal';
import { useState } from 'react';
import { Settings2, Check, ChevronDown } from 'lucide-react';
import { useBackLayer } from '@/lib/useBackLayer';
import AlertSettings, { NotificationControl } from './AlertSettings';
import { prepareTimerSound } from './alerts';

export default function Timer() {
  const { mode, timeLeft, isRunning, hasStarted, settings, task, setTask, announcement, completion, start, history, updateSettings } = useTimerStore();
  const totals = useTimerStore(selectTodayFocus);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const showSettings = settingsOpen;
  const showHistory = historyOpen && !isRunning;
  useBackLayer(showSettings, () => setSettingsOpen(false), 20);
  useBackLayer(showHistory, () => setHistoryOpen(false), 20);
  const modeLabel = mode === 'pomodoro' ? t('Pomodoro') : mode === 'shortBreak' ? t('Short Break') : t('Long Break');
  return <div className="relative isolate h-full overflow-y-auto bg-[var(--theme-canvas)]">
    <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 theme-ambient opacity-[var(--theme-ambient-opacity)]" />
    <div className="mx-auto flex min-h-full max-w-5xl flex-col items-center px-4 py-3 sm:px-10 sm:py-6">
      <header className="flex w-full items-center justify-between gap-4">
        <h1 className="app-page-title text-zinc-200">{t('Timer')}</h1>
        <button onClick={() => setSettingsOpen(value => !value)} title={t('Timer settings')} aria-expanded={showSettings} aria-controls="focus-settings" className="flex items-center gap-2 rounded-full px-4 py-2 text-sm text-zinc-400 transition-colors hover:bg-accent-muted hover:text-accent-soft"><Settings2 size={16} />{t('Timer settings')}</button>
      </header>
      <div id="focus-settings" inert={!showSettings} className={`grid w-full max-w-2xl transition-[grid-template-rows,opacity,margin] duration-200 ease-out motion-reduce:transition-none ${showSettings ? 'mt-6 grid-rows-[1fr] opacity-100' : 'mt-0 grid-rows-[0fr] opacity-0'}`}><div className="min-h-0 overflow-hidden">
      <section className="rounded-3xl border border-[var(--accent-border)] theme-surface p-5 sm:p-6">
        <div className="mb-5 flex items-center justify-between"><div><h2 className="text-sm font-medium text-zinc-200">{t("Design your rhythm")}</h2><p className="mt-1 text-xs text-zinc-500">{t("A study routine that works for you.")}</p></div><button onClick={() => setSettingsOpen(false)} className="flex items-center gap-1.5 rounded-full bg-accent px-3 py-2 text-xs font-medium text-accent-foreground transition hover:brightness-110"><Check size={13} />{t("Done")}</button></div>
        <div className="mb-5 flex justify-center"><ModeSelector /></div>
        <div className="grid gap-4 sm:grid-cols-3">
          {(['pomodoro', 'shortBreak', 'longBreak'] as const).map(key => <label key={key} className="text-xs text-zinc-500">{key === 'pomodoro' ? t("Study (minutes)") : key === 'shortBreak' ? t("Short break (minutes)") : t("Long break (minutes)")}<input disabled={hasStarted} type="number" min={1} max={180} value={settings[key] / 60} onChange={e => updateSettings({ [key]: Number(e.target.value) * 60 })} className="mt-2 w-full rounded-lg border border-white/10 bg-black/20 px-3 py-2 text-zinc-200 disabled:opacity-40" /></label>)}
        </div>
        <div className="mt-4 flex flex-wrap gap-2">{[[15, 3], [25, 5], [45, 10], [50, 10]].map(([focus, rest]) => <button key={focus} disabled={hasStarted} onClick={() => updateSettings({ pomodoro: focus * 60, shortBreak: rest * 60 })} className="rounded-lg border border-white/10 px-3 py-1.5 text-xs text-zinc-400 transition hover:border-accent hover:text-accent-soft disabled:opacity-30">{t('timerPreset', { focus, rest })}</button>)}</div>
        {hasStarted && <p className="mt-4 text-xs text-accent-soft">{t("Finish or reset this session to change its rhythm.")}</p>}
        <AlertSettings />
      </section>
      </div></div>

      <div className="flex w-full flex-1 flex-col items-center justify-center py-4 sm:py-10">
        <form className="w-full max-w-sm text-center" onSubmit={event => { event.preventDefault(); prepareTimerSound(); start(); }}>
          {mode === 'pomodoro' ? <>
            <label htmlFor="focus-intention" className="text-base text-zinc-400">{t('What will you work on?')}</label>
            {hasStarted ? <p className="mt-3 break-words text-lg font-medium text-zinc-100">{task}</p> : <input id="focus-intention" value={task} onChange={event => setTask(event.target.value)} maxLength={160} placeholder={t('For example, read a book')} aria-describedby="intent-hint" className="mt-3 w-full rounded-2xl border border-white/10 bg-white/[0.025] px-5 py-3.5 text-center text-base text-zinc-100 outline-none transition-colors placeholder:text-zinc-600 focus:border-accent" />}
          </> : <p className="text-base text-zinc-400">{t('Take a breath')}</p>}
        </form>
        <div className="relative my-4 aspect-square w-full max-w-[min(18rem,38svh)] sm:my-6 sm:max-w-[360px]" key={mode}>
          <ProgressRing progress={timeLeft / settings[mode]} isRunning={isRunning} />
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-4">
            <p className="text-sm font-medium text-accent-soft">{modeLabel}</p>
            <TimerDigits seconds={timeLeft} />
          </div>
        </div>
        <Controls />
        <div className="mt-1 max-w-sm text-center"><NotificationControl /></div>
        <p id="intent-hint" className="sr-only">{mode === 'pomodoro' && !task.trim() ? t('Name your intention to begin.') : ''}</p>
        <p role="status" aria-live="polite" className={announcement && !completion ? 'mt-4 max-w-sm text-center text-sm text-zinc-400' : 'sr-only'}>{!completion && announcement}</p>
        <div className="mt-5 w-full max-w-md sm:mt-7"><DailyGoal /></div>
      </div>
      <section className="w-full max-w-md border-t border-white/[0.06] pt-4">
        <button onClick={() => setHistoryOpen(value => !value)} disabled={isRunning} aria-expanded={showHistory} aria-controls="focus-history" className="flex w-full items-center justify-between gap-3 rounded-lg py-2 text-sm text-zinc-400 transition-colors hover:text-accent-soft disabled:opacity-30"><span>{t('Study history')}</span><span className="flex items-center gap-2 text-zinc-500">{t('sessionsToday', { count: totals.completedSessions })}<ChevronDown size={15} className={showHistory ? 'rotate-180 transition-transform' : 'transition-transform'} /></span></button>
        <div id="focus-history" inert={!showHistory} className={`grid transition-[grid-template-rows,opacity] duration-200 motion-reduce:transition-none ${showHistory ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}><div className="min-h-0 overflow-hidden">
          <p className="mt-3 text-sm leading-6 text-zinc-500">{t('Only completed study sessions count towards your goal. Breaks and skipped sessions do not.')}</p>
          {history.length === 0 ? <p className="py-5 text-sm text-zinc-500">{t('No sessions yet')}</p> : <ul className="mt-4 space-y-2 pb-4">{history.slice(0, 50).map(session => <li key={session.id} className="flex items-center justify-between gap-4 rounded-xl bg-white/[0.025] px-4 py-3"><div className="min-w-0"><p className="break-words text-sm text-zinc-300">{session.task}</p><p className="mt-1 text-xs text-zinc-500">{formatDate(session.completedAt, { dateStyle: 'medium', timeStyle: 'short' })}</p></div><span className="shrink-0 text-sm tabular-nums text-accent-soft">{t('minutes', { count: Math.round(session.focusSeconds / 60) })}</span></li>)}</ul>}
        </div></div>
      </section>
    </div>
  </div>;
}
