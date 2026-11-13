import { t } from '@/i18n';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { localDay, sessionDayFor } from '@/lib/timerDay';
export { localDay } from '@/lib/timerDay';

export type TimerMode = 'pomodoro' | 'shortBreak' | 'longBreak';
export interface TimerSettings { pomodoro: number; shortBreak: number; longBreak: number }
export interface FocusTotals { focusSeconds: number; completedSessions: number }
export interface FocusSession { id: string; task: string; focusSeconds: number; completedAt: number }
export interface TimerCompletion { id: string; mode: TimerMode; nextMode: TimerMode; deadline: number }
const defaults: TimerSettings = { pomodoro: 1500, shortBreak: 300, longBreak: 900 };
export const durationFor = (mode: TimerMode, settings: TimerSettings) => settings[mode];
const cleanSettings = (patch: Partial<TimerSettings> = {}): TimerSettings => Object.fromEntries(
  Object.entries(defaults).map(([key, fallback]) => {
    const value = patch[key as TimerMode];
    return [key, typeof value === 'number' && Number.isFinite(value) ? Math.min(10800, Math.max(60, Math.round(value))) : fallback];
  }),
) as unknown as TimerSettings;

interface TimerState {
  mode: TimerMode;
  timeLeft: number;
  isRunning: boolean;
  hasStarted: boolean;
  pomodoroCount: number;
  deadline: number | null;
  remainingMs: number;
  task: string;
  settings: TimerSettings;
  dailyTotals: Record<string, FocusTotals>;
  today: string;
  sessionDay: string;
  announcement: string;
  completion: TimerCompletion | null;
  history: FocusSession[];
  dailyGoalMinutes: number;
  setDailyGoal: (minutes: number) => void;
  start: () => void;
  pause: () => void;
  reset: () => void;
  newSession: () => void;
  skip: () => void;
  tick: () => void;
  setTask: (task: string) => void;
  setMode: (mode: TimerMode) => void;
  updateSettings: (patch: Partial<TimerSettings>) => void;
  dismissCompletion: () => void;
}
const idle = (mode: TimerMode, settings: TimerSettings) => ({
  mode, timeLeft: settings[mode], remainingMs: settings[mode] * 1000,
  isRunning: false, hasStarted: false, deadline: null,
});

// Persist the absolute deadline so running sessions include time spent away.
export const useTimerStore = create<TimerState>()(persist((set, get) => ({
  ...idle('pomodoro', defaults), settings: defaults, pomodoroCount: 0,
  task: '', dailyTotals: {}, today: localDay(), sessionDay: localDay(), announcement: '', completion: null,
  history: [], dailyGoalMinutes: 120,
  setDailyGoal: minutes => {
    if (!Number.isFinite(minutes)) return;
    get().tick();
    const s = get();
    const dailyGoalMinutes = Math.min(960, Math.max(15, Math.round(minutes)));
    if (dailyGoalMinutes === s.dailyGoalMinutes) return;
    set({ dailyGoalMinutes, ...idle('pomodoro', s.settings), pomodoroCount: 0, sessionDay: localDay(), announcement: '', completion: null });
  },
  setTask: task => {
    get().tick();
    const s = get();
    if (s.hasStarted) return;
    const value = task.slice(0, 160);
    set({ task: value, ...(value.trim() !== s.task.trim() ? { ...idle('pomodoro', s.settings), pomodoroCount: 0, sessionDay: localDay(), announcement: '', completion: null } : {}) });
  },
  start: () => {
    const wasRunning = get().isRunning;
    get().tick();
    const s = get();
    if (wasRunning || s.isRunning || (s.mode === 'pomodoro' && !s.task.trim())) return;
    set({ isRunning: true, hasStarted: true, task: s.task.trim(), deadline: Date.now() + s.remainingMs, announcement: '', completion: null });
  },
  pause: () => {
    get().tick();
    const s = get();
    if (!s.isRunning || s.deadline === null) return;
    const remainingMs = Math.max(0, s.deadline - Date.now());
    set({ remainingMs, timeLeft: Math.ceil(remainingMs / 1000), isRunning: false, deadline: null });
  },
  reset: () => { const s = get(); set({ ...idle(s.mode, s.settings), announcement: '', completion: null }); },
  newSession: () => {
    get().tick();
    const s = get();
    set({ ...idle('pomodoro', s.settings), task: '', pomodoroCount: 0, sessionDay: localDay(), announcement: '', completion: null });
  },
  dismissCompletion: () => set({ completion: null, announcement: '' }),
  skip: () => {
    const wasRunning = get().isRunning;
    get().tick();
    const s = get();
    if (wasRunning && !s.isRunning) return;
    // A skipped focus session never earns focus time or a cycle dot.
    const mode = s.mode === 'pomodoro' ? 'shortBreak' : 'pomodoro';
    set({ ...idle(mode, s.settings), pomodoroCount: s.mode === 'longBreak' ? 0 : s.pomodoroCount, announcement: t("Session skipped. No focus time added."), completion: null });
  },
  tick: () => {
    const s = get();
    const now = Date.now();
    const today = localDay(now);
    const dayChanged = s.today !== today;
    if (!s.isRunning || s.deadline === null) {
      if (s.sessionDay !== today) set({ today, ...idle('pomodoro', s.settings), pomodoroCount: 0, sessionDay: today, announcement: '', completion: null });
      else if (dayChanged) set({ today });
      return;
    }
    const remainingMs = Math.max(0, s.deadline - now);
    if (remainingMs > 0) {
      const timeLeft = Math.ceil(remainingMs / 1000);
      if (dayChanged || timeLeft !== s.timeLeft) set({ today, timeLeft });
      return;
    }
    const focus = s.mode === 'pomodoro';
    const cycleCount = s.sessionDay === today ? s.pomodoroCount : 0;
    const count = focus ? cycleCount + 1 : s.mode === 'longBreak' ? 0 : cycleCount;
    const mode = focus ? (count >= 4 ? 'longBreak' : 'shortBreak') : 'pomodoro';
    const day = localDay(s.deadline);
    const stale = day !== today;
    const recorded = s.history.some(session => session.id === `focus-${s.deadline}`);
    const credit = focus && !recorded;
    const previous = s.dailyTotals[day] ?? { focusSeconds: 0, completedSessions: 0 };
    // One atomic transition stops the clock and credits completion exactly once.
    set({ today, ...idle(stale ? 'pomodoro' : mode, s.settings), pomodoroCount: stale ? 0 : count, sessionDay: today,
      history: credit ? [{ id: `focus-${s.deadline}`, task: s.task, focusSeconds: s.settings.pomodoro, completedAt: s.deadline }, ...s.history] : s.history,
      dailyTotals: credit ? { ...s.dailyTotals, [day]: {
        focusSeconds: previous.focusSeconds + s.settings.pomodoro,
        completedSessions: previous.completedSessions + 1,
      } } : s.dailyTotals,
      announcement: stale ? '' : focus ? t("Focus session complete. You earned a break.") : t("Break complete. Ready for your next intention."),
      completion: stale ? null : { id: `${s.mode}:${s.deadline}`, mode: s.mode, nextMode: mode, deadline: s.deadline },
    });
  },
  setMode: (mode) => {
    get().tick();
    const s = get();
    if (s.hasStarted || mode === s.mode) return;
    set({ ...idle(mode, s.settings), pomodoroCount: s.pomodoroCount >= 4 && mode === 'pomodoro' ? 0 : s.pomodoroCount, announcement: '', completion: null });
  },
  updateSettings: (patch) => {
    get().tick();
    const s = get();
    if (s.hasStarted) return;
    const settings = cleanSettings({ ...s.settings, ...patch });
    set({ settings, ...idle(s.mode, settings) });
  },
}), {
  name: 'anordesk-timer',
  partialize: ({ settings, dailyTotals, task, mode, timeLeft, isRunning, hasStarted, deadline, remainingMs, pomodoroCount, history, dailyGoalMinutes, sessionDay }) => ({
    settings, dailyTotals, task, mode, timeLeft, isRunning, hasStarted, deadline, remainingMs, pomodoroCount,
    history, dailyGoalMinutes, sessionDay,
  }),
  merge: (persisted, current) => {
    const saved = persisted as Partial<TimerState> | undefined;
    const settings = cleanSettings(saved?.settings);
    const mode = saved?.mode === 'shortBreak' || saved?.mode === 'longBreak' ? saved.mode : 'pomodoro';
    const deadline = typeof saved?.deadline === 'number' && Number.isFinite(saved.deadline) ? saved.deadline : null;
    const isRunning = saved?.isRunning === true && deadline !== null;
    const hasStarted = isRunning || saved?.hasStarted === true;
    const pausedMs = typeof saved?.remainingMs === 'number' && Number.isFinite(saved.remainingMs)
      ? saved.remainingMs : (saved?.timeLeft ?? settings[mode]) * 1000;
    const remainingMs = isRunning
      ? Math.max(0, deadline! - Date.now())
      : hasStarted && Number.isFinite(pausedMs) ? Math.max(0, Math.min(settings[mode] * 1000, pausedMs)) : settings[mode] * 1000;
    return { ...current, settings, mode, isRunning, hasStarted,
      deadline: isRunning ? deadline : null, remainingMs, timeLeft: Math.ceil(remainingMs / 1000),
      pomodoroCount: Number.isInteger(saved?.pomodoroCount) ? Math.max(0, Math.min(4, saved!.pomodoroCount!)) : 0,
      today: localDay(), sessionDay: sessionDayFor({ ...saved, settings }),
      history: Array.isArray(saved?.history) ? saved.history : [],
      dailyGoalMinutes: typeof saved?.dailyGoalMinutes === 'number' && Number.isFinite(saved.dailyGoalMinutes) ? Math.min(960, Math.max(15, saved.dailyGoalMinutes)) : 120,
      dailyTotals: saved?.dailyTotals ?? {}, task: typeof saved?.task === 'string' ? saved.task.slice(0, 160) : '',
    };
  },
  // Use the hydrated state's action: safe even during synchronous store creation.
  // An expired session completes once, with its original deadline's date.
  onRehydrateStorage: () => (state) => state?.tick(),
}));
const EMPTY_TOTALS: FocusTotals = { focusSeconds: 0, completedSessions: 0 };
export const selectTodayFocus = (s: TimerState) => s.dailyTotals[s.today] ?? EMPTY_TOTALS;

