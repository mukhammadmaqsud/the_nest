import { useRef, useState, type FormEvent } from 'react';
import { Check, Pencil, Target } from 'lucide-react';
import { t, formatNumber } from '@/i18n';
import { useTimerStore, selectTodayFocus } from '@/store/useTimerStore';
import Modal from '@/components/ui/Modal';
import { studyDuration } from '@/lib/studyDuration';

export default function DailyGoal() {
  const goal = useTimerStore(s => s.dailyGoalMinutes);
  const setGoal = useTimerStore(s => s.setDailyGoal);
  const { focusSeconds } = useTimerStore(selectTodayFocus);
  const done = Math.floor(focusSeconds / 60);
  const goalProgress = `${studyDuration(focusSeconds)} / ${studyDuration(goal * 60)}`;
  const isRunning = useTimerStore(s => s.isRunning);
  const hasStarted = useTimerStore(s => s.hasStarted);
  const goalTrigger = useRef<HTMLButtonElement>(null);
  const [pendingGoal, setPendingGoal] = useState<number | null>(null);
  const [editing, setEditing] = useState(false);
  const [hours, setHours] = useState(String(goal / 60));
  const showEditor = editing && !isRunning;
  const applyGoal = (minutes: number) => { setGoal(minutes); setHours(String(minutes / 60)); setEditing(false); setPendingGoal(null); requestAnimationFrame(() => goalTrigger.current?.focus({ preventScroll: true })); };
  const chooseGoal = (minutes: number) => {
    if (minutes !== goal && hasStarted) setPendingGoal(minutes);
    else applyGoal(minutes);
  };
  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const value = Number(hours);
    if (!Number.isFinite(value) || value < 0.25 || value > 16) return;
    chooseGoal(value * 60);
  };

  return <section aria-label={t('Daily goal')} className="w-full">
    <div className="flex items-center justify-between gap-3">
      <div><p className="flex items-center gap-2 text-sm font-medium text-zinc-400"><Target size={14} />{t('Daily goal')}</p><p className="mt-2 text-sm tabular-nums text-zinc-300">{goalProgress}</p></div>
      <button ref={goalTrigger} type="button" disabled={isRunning} aria-expanded={showEditor} aria-controls="daily-goal-editor" onClick={() => { setHours(String(goal / 60)); setEditing(value => !value); }} className="flex items-center gap-2 rounded-full px-3 py-2 text-sm text-accent-soft transition-colors hover:bg-accent-muted disabled:opacity-30"><Pencil size={12} />{t('Change goal')}</button>
    </div>
    <div role="progressbar" aria-label={t('Daily goal')} aria-valuemin={0} aria-valuemax={goal} aria-valuenow={Math.min(done, goal)} className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/5"><div className="h-full rounded-full bg-accent shadow-[0_0_12px_var(--accent-glow)] transition-[width] duration-700 ease-out motion-reduce:transition-none" style={{ width: `${Math.min(100, done / goal * 100)}%` }} /></div>
    <div id="daily-goal-editor" inert={!showEditor} className={`grid transition-[grid-template-rows,opacity] duration-200 motion-reduce:transition-none ${showEditor ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}><div className="min-h-0 overflow-hidden">
      <p className="mt-4 text-sm leading-6 text-zinc-400">{t('How much will you study today?')}</p>
      <p className="mt-2 text-xs leading-5 text-zinc-500">{t('timer.goalResetHint')}</p>
      <div className="mt-3 grid grid-cols-4 gap-2">{[1, 2, 3, 4].map(value => <button key={value} type="button" aria-pressed={goal === value * 60} onClick={() => chooseGoal(value * 60)} className={`rounded-xl border px-2 py-2.5 text-sm transition-colors ${goal === value * 60 ? "border-accent bg-accent text-accent-foreground" : 'border-white/10 text-zinc-300 hover:border-accent hover:text-accent-soft'}`}>{formatNumber(value)} {t('hoursShort')}</button>)}</div>
      <form onSubmit={save} className="mt-4 flex items-end gap-2"><label className="min-w-0 flex-1 text-xs text-zinc-400">{t('Daily goal (hours)')}<input required type="number" min={0.25} max={16} step={0.25} value={hours} onChange={event => setHours(event.target.value)} className="mt-2 w-full rounded-xl border border-white/10 bg-black/20 px-3 py-2.5 text-zinc-200 outline-none focus:border-accent" /></label><button type="submit" className="flex items-center gap-1.5 rounded-xl bg-accent px-4 py-2.5 text-xs font-medium text-accent-foreground transition hover:brightness-110"><Check size={13} />{t('Save goal')}</button></form>
    </div></div>
    {pendingGoal !== null && <Modal compact title={t('timer.goalResetTitle')} onClose={() => setPendingGoal(null)}><p className="text-sm leading-6 text-zinc-400">{t('timer.goalResetHint')}</p><div className="mt-5 flex flex-wrap justify-end gap-2"><button type="button" data-autofocus className="app-button app-button-secondary" onClick={() => setPendingGoal(null)}>{t('Cancel')}</button><button type="button" className="app-button app-button-primary" onClick={() => applyGoal(pendingGoal)}>{t('Save goal')}</button></div></Modal>}
  </section>;
}
