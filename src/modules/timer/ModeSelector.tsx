import { t } from '@/i18n';
import React from 'react';
import { useTimerStore, type TimerMode } from '@/store/useTimerStore';

// ─── Config ───────────────────────────────────────────────────────────────────

const MODES: { id: TimerMode; label: string }[] = [
  { id: 'pomodoro',   label: t("Pomodoro")    },
  { id: 'shortBreak', label: t("Short Break") },
  { id: 'longBreak',  label: t("Long Break")  },
];

// ─── Component ───────────────────────────────────────────────────────────────

const ModeSelector: React.FC = () => {
  const { mode, setMode, hasStarted } = useTimerStore();

  return (
    <div
      className="grid w-full grid-cols-3 items-center gap-0.5 p-1 md:flex md:w-auto rounded-xl bg-white/[0.04] border border-white/[0.06]"
      role="group"
      aria-label={t("Timer mode")}
    >
      {MODES.map(({ id, label }) => {
        const isActive = mode === id;
        return (
          <button
            key={id}
            disabled={hasStarted}
            aria-pressed={isActive}
            onClick={() => setMode(id)}
            className={[
              'min-w-0 px-2 py-2 rounded-lg text-xs font-medium sm:px-3 sm:text-[13px]',
              'transition-all duration-200 disabled:cursor-not-allowed focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-soft motion-reduce:transition-none',
              isActive
                ? 'bg-accent-muted text-accent-soft'
                : 'text-zinc-400 hover:text-zinc-300 hover:bg-white/[0.04]',
            ].join(' ')}
          >
            {label}
          </button>
        );
      })}
    </div>
  );
};

export default ModeSelector;

