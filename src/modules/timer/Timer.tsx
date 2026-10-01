import { useTimerStore, selectTodayFocus } from '@/store/useTimerStore';
import ModeSelector from './ModeSelector';
import ProgressRing from './ProgressRing';
import TimerDigits from './TimerDigits';
import Controls from './Controls';

export default function Timer() {
  const { mode, timeLeft, isRunning, hasStarted, pomodoroCount, settings, task, setTask, announcement, start } = useTimerStore();
  const totals = useTimerStore(selectTodayFocus);
  const minutes = Math.floor(totals.focusSeconds / 60);
  return <div className="relative isolate h-full overflow-y-auto scrollbar-thin bg-[#09090b]">
    <div aria-hidden="true" className={`pointer-events-none absolute inset-0 -z-10 transition-opacity duration-[2000ms] motion-reduce:transition-none ${isRunning ? 'opacity-100' : 'opacity-30'}`}>
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_42%,var(--accent-muted),transparent_65%)] motion-safe:animate-breathe" />
    </div>
    <div className="mx-auto flex min-h-full max-w-5xl flex-col items-center px-4 py-8 sm:px-10">
      <div className="mb-8 flex w-full items-center justify-between gap-4">
        <div><p className="text-[10px] uppercase tracking-[0.3em] text-accent-soft">A little space for clarity</p><h1 className="mt-2 text-xl font-medium tracking-tight text-zinc-200">Focus room<span className="text-accent-soft">.</span></h1></div>
        <span className="hidden text-[10px] uppercase tracking-[0.2em] text-zinc-500 sm:block">One thing at a time</span>
      </div>
      <ModeSelector />
      <form className="mt-7 w-full max-w-sm text-center" onSubmit={e => { e.preventDefault(); start(); }}>
        <label htmlFor="focus-intention" className="text-[10px] uppercase tracking-[0.2em] text-zinc-500">{mode !== 'pomodoro' ? 'Your next intention' : hasStarted ? 'Your only priority' : 'What are you focusing on?'}</label>
        {hasStarted && mode === 'pomodoro' ? <p className="mt-3 break-words text-base text-zinc-200">{task}</p> : <input id="focus-intention" value={task} onChange={e => setTask(e.target.value)} disabled={hasStarted} maxLength={160} placeholder="Give this moment a purpose…" aria-describedby="intent-hint" className="mt-2 w-full rounded-xl border border-white/[0.08] bg-white/[0.025] px-4 py-3 text-center text-sm text-zinc-200 outline-none transition-colors placeholder:text-zinc-600 focus:border-accent disabled:opacity-50" />}
      </form>
      <div className="relative my-5 aspect-square w-full max-w-[360px]" key={mode}>
        <ProgressRing progress={timeLeft / settings[mode]} isRunning={isRunning} />
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <p className="mb-3 text-[9px] uppercase tracking-[0.3em] text-accent-soft">{isRunning ? mode === 'pomodoro' ? 'Deep focus' : 'Breathe slowly' : hasStarted ? 'On your time' : 'Make room for progress'}</p>
          <TimerDigits seconds={timeLeft} />
          <p className="mt-3 text-[10px] uppercase tracking-[0.2em] text-zinc-500">{mode === 'pomodoro' ? 'Stay with this moment' : 'Rest is part of the work'}</p>
        </div>
      </div>
      <Controls />
      <p id="intent-hint" className="mt-4 min-h-5 text-center text-xs text-zinc-500">{announcement || (mode === 'pomodoro' && !task.trim() ? 'Name your intention to begin.' : isRunning ? 'Nothing else needs you right now.' : hasStarted ? 'Take your time. Your place is saved.' : 'Ready when you are.')}</p>
      <div className="mt-5 flex items-center gap-2" aria-label={`${pomodoroCount} of 4 focus sessions complete`}>
        {Array.from({ length: 4 }, (_, i) => <span key={i} className={`h-1.5 w-5 rounded-full transition-colors duration-500 motion-reduce:transition-none ${i < pomodoroCount ? 'bg-accent' : 'bg-white/10'}`} />)}
        <span className="ml-2 text-[10px] text-zinc-500">{pomodoroCount >= 4 ? 'Long break earned' : `${4 - pomodoroCount} to a long break`}</span>
      </div>
      <div className="mt-8 flex w-full max-w-sm justify-center gap-10 border-t border-white/[0.06] pt-5">
        <div><p className="text-[9px] uppercase tracking-[0.18em] text-zinc-500">Today's focus</p><p className="mt-2 text-lg tabular-nums text-zinc-300">{Math.floor(minutes / 60)}<span className="mr-2 text-xs text-zinc-500">h</span>{minutes % 60}<span className="text-xs text-zinc-500">m</span></p></div>
        <div><p className="text-[9px] uppercase tracking-[0.18em] text-zinc-500">Completed sessions</p><p className="mt-2 text-lg tabular-nums text-zinc-300">{totals.completedSessions}<span className="ml-2 text-xs text-zinc-500">today</span></p></div>
      </div>
    </div>
  </div>;
}
