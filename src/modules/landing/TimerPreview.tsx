import { useEffect, useRef, useState } from 'react';
import { Pause, Play, RotateCcw, Settings2 } from 'lucide-react';
import ProgressRing from '@/modules/timer/ProgressRing';
import TimerDigits from '@/modules/timer/TimerDigits';
import { t } from '@/i18n';
import { secondsRemaining } from './demo';
import { Collapse } from './LandingMotion';

const phases = [{ id: 'pomodoro', label: t('Pomodoro'), seconds: 1500 }, { id: 'shortBreak', label: t('Short Break'), seconds: 300 }, { id: 'longBreak', label: t('Long Break'), seconds: 900 }] as const;
export default function TimerPreview({ visible }: { visible: boolean }) {
  const [mode, setMode] = useState(0);
  const [duration, setDuration] = useState(1500);
  const [remaining, setRemaining] = useState(1500);
  const [running, setRunning] = useState(false);
  const [settings, setSettings] = useState(false);
  const [task, setTask] = useState(t('welcome.sampleTitle'));
  const deadline = useRef(0);
  useEffect(() => {
    if (!running || !visible) return;
    const tick = () => { const next = secondsRemaining(deadline.current, Date.now()); setRemaining(next); if (next === 0) setRunning(false); };
    tick(); const timer = window.setInterval(tick, 250); return () => window.clearInterval(timer);
  }, [running, visible]);
  const toggle = () => {
    if (running) { setRemaining(secondsRemaining(deadline.current, Date.now())); setRunning(false); }
    else { const next = remaining || duration; deadline.current = Date.now() + next * 1000; setRemaining(next); setSettings(false); setRunning(true); }
  };
  return <div className="demo-timer">
    <header><h3>{t('Timer')}</h3><button type="button" className="demo-quiet" disabled={running} aria-expanded={settings} aria-controls="demo-timer-settings" onClick={() => setSettings(value => !value)}><Settings2 size={15} />{t('Timer settings')}</button></header>
    <Collapse id="demo-timer-settings" open={settings}><div className="demo-timer-settings"><div className="demo-timer-modes" role="group" aria-label={t('Timer mode')}>{phases.map((phase, index) => <button type="button" key={phase.id} aria-pressed={mode === index} onClick={() => { setMode(index); setDuration(phase.seconds); setRemaining(phase.seconds); }}>{phase.label}</button>)}</div><label>{t('demo.duration')}<input type="number" min={1} max={180} value={duration / 60} onChange={event => { const seconds = Math.max(1, Math.min(180, Number(event.target.value) || 1)) * 60; setDuration(seconds); setRemaining(seconds); }} /></label></div></Collapse>
    <div className="demo-timer-main"><label htmlFor="demo-focus-task">{mode === 0 ? t('What will you work on?') : t('Take a breath')}</label><input id="demo-focus-task" maxLength={100} value={task} readOnly={running} onChange={event => setTask(event.target.value)} placeholder={t('For example, read a book')} />
      <div className={`demo-timer-ring ${running ? 'is-running' : ''}`}><ProgressRing progress={remaining / duration} isRunning={running} /><div><span>{phases[mode].label}</span><TimerDigits seconds={remaining} /></div></div>
      <div className="demo-timer-controls"><button type="button" className="demo-icon" aria-label={t('Reset current session')} onClick={() => { setRunning(false); setRemaining(duration); }}><RotateCcw size={17} /></button><button type="button" className="app-button app-button-primary" disabled={mode === 0 && !task.trim()} onClick={toggle}>{running ? <Pause size={16} /> : <Play size={16} />}{t(running ? 'Pause' : remaining < duration ? 'Resume' : mode === 0 ? 'Begin focus' : 'Begin break')}</button><span className="demo-timer-spacer" /></div>
      <p className="demo-timer-hint" role="status">{remaining === 0 ? t('demo.timerComplete') : t('demo.timerHint')}</p>
    </div>
  </div>;
}
