import { useId, useState, type FormEvent } from 'react';
import { t } from '@/i18n';
import SettingsPanel from '@/components/ui/SettingsPanel';
import SettingsSelect from '@/components/ui/SettingsSelect';
import { useTimerStore } from '@/store/useTimerStore';
import AlertSettings from './AlertSettings';

const modes = ['pomodoro', 'shortBreak', 'longBreak'] as const;
const presets = [[15, 3], [25, 5], [45, 10], [50, 10]];
export default function TimerSettings({ onClose }: { onClose: () => void }) {
  const { settings, hasStarted, updateSettings } = useTimerStore();
  const [tab, setTab] = useState<'time' | 'alerts'>('time');
  const [draft, setDraft] = useState(() => Object.fromEntries(modes.map(mode => [mode, String(settings[mode] / 60)])) as Record<typeof modes[number], string>);
  const id = useId();
  const dirty = modes.some(mode => Number(draft[mode]) * 60 !== settings[mode]);
  const preset = presets.find(([focus, rest]) => focus === Number(draft.pomodoro) && rest === Number(draft.shortBreak));
  const save = (event: FormEvent) => {
    event.preventDefault();
    if (!hasStarted) updateSettings(Object.fromEntries(modes.map(mode => [mode, Number(draft[mode]) * 60])));
    onClose();
  };
  return <SettingsPanel title={t('timerSettings.title')} onClose={onClose}>
    <div className="settings-tabs" role="tablist" aria-label={t('timerSettings.title')} onKeyDown={event => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      const next = event.key === 'Home' ? 'time' : event.key === 'End' ? 'alerts' : tab === 'time' ? 'alerts' : 'time';
      setTab(next); event.currentTarget.querySelector<HTMLButtonElement>(`[data-tab="${next}"]`)?.focus();
    }}>
      {(['time', 'alerts'] as const).map(value => <button key={value} data-tab={value} id={`${id}-${value}`} role="tab" aria-selected={tab === value} aria-controls={`${id}-${value}-panel`} tabIndex={tab === value ? 0 : -1} onClick={() => setTab(value)}>{t(value === 'time' ? 'timerSettings.time' : 'timerSettings.alertsTab')}</button>)}
    </div>
    <div id={`${id}-time-panel`} role="tabpanel" aria-labelledby={`${id}-time`} hidden={tab !== 'time'}>
      <form onSubmit={save} data-app-unsaved={dirty}>
        <h3 className="settings-section-title">{t('timerSettings.duration')}</h3>
        {modes.map(mode => <label key={mode} className="settings-row"><span>{t(mode === 'pomodoro' ? 'Pomodoro' : mode === 'shortBreak' ? 'Short Break' : 'Long Break')}</span><span className="timer-duration-field"><input type="number" inputMode="numeric" min={1} max={180} step={1} required disabled={hasStarted} value={draft[mode]} onChange={event => setDraft({ ...draft, [mode]: event.target.value })} /><span>{t('timerSettings.minutes')}</span></span></label>)}
        <div className="timer-presets"><SettingsSelect label={t('timerSettings.preset')} disabled={hasStarted} value={preset ? String(preset[0]) : ''} options={[
          { value: '', label: t('timerSettings.custom') },
          ...presets.map(([focus, rest]) => ({ value: String(focus), label: t('timerPreset', { focus, rest }) })),
        ]} onChange={selected => {
          const value = presets.find(([focus]) => focus === Number(selected));
          if (value) setDraft({ ...draft, pomodoro: String(value[0]), shortBreak: String(value[1]) });
        }} /></div>
        <p className="settings-hint">{t(hasStarted ? 'Finish or reset this session to change its rhythm.' : 'timerSettings.longBreakHint')}</p>
        <div className="settings-footer"><button type="button" className="app-button app-button-secondary" onClick={onClose}>{t('Cancel')}</button><button type="submit" className="app-button app-button-primary">{t(dirty && !hasStarted ? 'Save' : 'Done')}</button></div>
      </form>
    </div>
    <div id={`${id}-alerts-panel`} role="tabpanel" aria-labelledby={`${id}-alerts`} hidden={tab !== 'alerts'}><AlertSettings /><p className="settings-hint">{t('timerSettings.deviceSaved')}</p></div>
  </SettingsPanel>;
}
