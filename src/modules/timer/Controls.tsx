import { t } from '@/i18n';
import { Play, Pause, RotateCcw, SkipForward } from 'lucide-react';
import { useTimerStore } from '@/store/useTimerStore';
import { prepareTimerSound } from './alerts';
const ghost = 'flex h-11 w-11 items-center justify-center rounded-xl text-zinc-500 transition-colors hover:bg-white/5 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-soft';
export default function Controls() {
  const { isRunning, hasStarted, mode, task, start, pause, reset, skip } = useTimerStore();
  return <div className="flex w-full max-w-sm items-center justify-center gap-2 md:w-auto md:max-w-none md:gap-5">
    <button className={`${ghost} ${hasStarted ? '' : 'invisible'}`} onClick={reset} aria-label={t("Reset current session")} title={t("Reset current session")}><RotateCcw size={17} /></button>
    <button onClick={isRunning ? pause : () => { prepareTimerSound(); start(); }} disabled={mode === 'pomodoro' && !task.trim()} aria-describedby="intent-hint" className="flex h-12 sm:h-14 min-w-0 flex-1 items-center justify-center gap-2 rounded-xl border border-accent bg-accent px-3 text-sm font-medium text-accent-foreground transition-all hover:brightness-125 active:scale-95 disabled:cursor-not-allowed disabled:opacity-35 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent-soft motion-reduce:transition-none md:min-w-44 md:flex-none md:gap-3 md:px-7 md:text-base">
      {isRunning ? <Pause size={16} /> : <Play size={16} />}{isRunning ? t("Pause") : hasStarted ? t("Resume") : mode === 'pomodoro' ? t("Begin focus") : t("Begin break")}
    </button>
    <button className={`${ghost} ${hasStarted || mode !== 'pomodoro' ? '' : 'invisible'}`} onClick={skip} aria-label={t("Skip session without credit")} title={t("Skip session without credit")}><SkipForward size={17} /></button>
  </div>;
}
