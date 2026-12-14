import { t } from '@/i18n';
import { useTimerStore } from '@/store/useTimerStore';
import ModeSelector from './ModeSelector';
import ProgressRing from './ProgressRing';
import TimerDigits from './TimerDigits';
import Controls from './Controls';
import DailyGoal from './DailyGoal';
import { useRef, useState } from 'react';
import { Plus, Settings2 } from 'lucide-react';
import TimerSettings from './TimerSettings';
import { prepareTimerSound } from './alerts';
import StudyHistory from './StudyHistory';
import Modal from '@/components/ui/Modal';

export default function Timer() {
  const { mode, timeLeft, isRunning, hasStarted, settings, task, setTask, announcement, completion, start, newSession } = useTimerStore();
  const intention = useRef<HTMLInputElement>(null);
  const [confirmNew, setConfirmNew] = useState(false);
  const freshSession = () => { newSession(); setConfirmNew(false); requestAnimationFrame(() => intention.current?.focus({ preventScroll: true })); };
  const [settingsOpen, setSettingsOpen] = useState(false);
  const showSettings = settingsOpen;
  const modeLabel = mode === 'pomodoro' ? t('Pomodoro') : mode === 'shortBreak' ? t('Short Break') : t('Long Break');
  return <div className="relative isolate h-full overflow-y-auto bg-[var(--theme-canvas)]">
    <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 theme-ambient opacity-[var(--theme-ambient-opacity)]" />
    <div className="mx-auto flex min-h-full max-w-5xl flex-col items-center px-4 py-3 sm:px-10 sm:py-6">
      <header className="flex w-full items-center justify-between gap-4">
        <h1 className="app-page-title text-zinc-200">{t('Timer')}</h1>
        <button onClick={() => setSettingsOpen(value => !value)} title={t('Timer settings')} aria-expanded={showSettings} aria-haspopup="dialog" className="flex items-center gap-2 rounded-full px-4 py-2 text-sm text-zinc-400 transition-colors hover:bg-accent-muted hover:text-accent-soft"><Settings2 size={16} />{t('Timer settings')}</button>
      </header>
      {settingsOpen && <TimerSettings onClose={() => setSettingsOpen(false)} />}

      <div className="flex w-full flex-1 flex-col items-center justify-center py-4 sm:py-10">
        <div className="mb-5"><ModeSelector /></div>
        <form className="w-full max-w-sm text-center" onSubmit={event => { event.preventDefault(); prepareTimerSound(); start(); }}>
          {mode === 'pomodoro' ? <>
            <label htmlFor="focus-intention" className="text-base text-zinc-400">{t('What will you work on?')}</label>
            {hasStarted ? <p className="mt-3 break-words text-lg font-medium text-zinc-100">{task}</p> : <input ref={intention} id="focus-intention" value={task} onChange={event => setTask(event.target.value)} maxLength={160} placeholder={t('For example, read a book')} aria-describedby="intent-hint" className="mt-3 w-full rounded-2xl border border-white/10 bg-white/[0.025] px-5 py-3.5 text-center text-base text-zinc-100 outline-none transition-colors placeholder:text-zinc-400 focus:border-accent" />}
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
        {(task.trim() || mode !== 'pomodoro' || hasStarted) && <button type="button" className="mt-3 flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm text-zinc-400 hover:bg-white/5 hover:text-zinc-200" onClick={() => hasStarted ? setConfirmNew(true) : freshSession()}><Plus size={15} aria-hidden="true" />{t('timer.newSession')}</button>}
        {confirmNew && <Modal compact title={t('timer.newSession')} onClose={() => setConfirmNew(false)}><p className="text-sm leading-6 text-zinc-400">{t('timer.newSessionHint')}</p><div className="mt-5 flex flex-wrap justify-end gap-2"><button type="button" data-autofocus className="app-button app-button-secondary" onClick={() => setConfirmNew(false)}>{t('Cancel')}</button><button type="button" className="app-button app-button-primary" onClick={freshSession}>{t('timer.startFresh')}</button></div></Modal>}
        <p id="intent-hint" className="sr-only">{mode === 'pomodoro' && !task.trim() ? t('Name your intention to begin.') : ''}</p>
        <p role="status" aria-live="polite" className={announcement && !completion ? 'mt-4 max-w-sm text-center text-sm text-zinc-400' : 'sr-only'}>{!completion && announcement}</p>
        <div className="mt-5 w-full max-w-md sm:mt-7"><DailyGoal /></div>
      </div>
      <StudyHistory />
    </div>
  </div>;
}
