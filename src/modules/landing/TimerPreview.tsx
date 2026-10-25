import { useEffect, useId, useState } from 'react';
import { Pause, Play, RotateCcw, Settings2 } from 'lucide-react';
import ProgressRing from '@/modules/timer/ProgressRing';
import TimerDigits from '@/modules/timer/TimerDigits';
import { t } from '@/i18n';
import { secondsRemaining } from './demo';
import { Collapse } from './LandingMotion';
import { useDemoSession } from './useDemoSession';

const phases = [{ id: 'pomodoro', label: t('Pomodoro'), seconds: 1500 }, { id: 'shortBreak', label: t('Short Break'), seconds: 300 }, { id: 'longBreak', label: t('Long Break'), seconds: 900 }] as const;
export default function TimerPreview({ visible }: { visible: boolean }) {
  const id = useId();
  const { timer, setTimer } = useDemoSession();
  const { mode, duration, remaining, running, deadline, task } = timer;
  const [settings, setSettings] = useState(false);
  useEffect(() => {
    if (!running || !visible) return;
    const tick = () => { const next = secondsRemaining(deadline, Date.now()); setTimer(current => current.remaining === next && current.running === (next > 0) ? current : { ...current, remaining: next, running: next > 0 }); };
    tick(); const timer = window.setInterval(tick, 250); return () => window.clearInterval(timer);
  }, [deadline, running, visible, setTimer]);
  const toggle = () => {
    setSettings(false);
    setTimer(current => current.running
      ? { ...current, remaining: secondsRemaining(current.deadline, Date.now()), running: false }
      : { ...current, remaining: current.remaining || current.duration, deadline: Date.now() + (current.remaining || current.duration) * 1000, running: true });
  };
  return <div className="demo-timer">
    <header><h3>{t('Timer')}</h3><button type="button" className="demo-quiet" disabled={running} aria-expanded={settings && !running} aria-controls={`${id}-settings`} onClick={() => setSettings(value => !value)}><Settings2 size={15} />{t('Timer settings')}</button></header>
    <Collapse id={`${id}-settings`} open={settings && !running}><div className="demo-timer-settings"><div className="demo-timer-modes" role="group" aria-label={t('Timer mode')}>{phases.map((phase, index) => <button type="button" key={phase.id} aria-pressed={mode === index} onClick={() => { setTimer(current => ({ ...current, mode: index, duration: phase.seconds, remaining: phase.seconds })); }}>{phase.label}</button>)}</div><label>{t('demo.duration')}<input type="number" min={1} max={180} value={duration / 60} onChange={event => { const seconds = Math.max(1, Math.min(180, Number(event.target.value) || 1)) * 60; setTimer(current => ({ ...current, duration: seconds, remaining: seconds })); }} /></label></div></Collapse>
    <div className="demo-timer-main"><label htmlFor={`${id}-task`}>{mode === 0 ? t('What will you work on?') : t('Take a breath')}</label><input id={`${id}-task`} maxLength={100} value={task} readOnly={running} onChange={event => setTimer(current => ({ ...current, task: event.target.value }))} placeholder={t('For example, read a book')} />
      <div className={`demo-timer-ring ${running ? 'is-running' : ''}`}><ProgressRing progress={remaining / duration} isRunning={running} /><div><span>{phases[mode].label}</span><TimerDigits seconds={remaining} /></div></div>
      <div className="demo-timer-controls"><button type="button" className="demo-icon" aria-label={t('Reset current session')} onClick={() => { setTimer(current => ({ ...current, running: false, remaining: current.duration })); }}><RotateCcw size={17} /></button><button type="button" className="app-button app-button-primary" disabled={mode === 0 && !task.trim()} onClick={toggle}>{running ? <Pause size={16} /> : <Play size={16} />}{t(running ? 'Pause' : remaining < duration ? 'Resume' : mode === 0 ? 'Begin focus' : 'Begin break')}</button><span className="demo-timer-spacer" /></div>
      <p className="demo-timer-hint" role="status">{remaining === 0 ? t('demo.timerComplete') : t('demo.timerHint')}</p>
    </div>
  </div>;
}
