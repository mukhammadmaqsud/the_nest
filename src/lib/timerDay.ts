export const localDay = (timestamp = Date.now()) => {
  const d = new Date(timestamp);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** Older snapshots have no cycle date. Only infer it when the state has evidence. */
export function sessionDayFor(saved: { sessionDay?: string; mode?: string; deadline?: number | null; settings?: Partial<{ pomodoro: number; shortBreak: number; longBreak: number }>; pomodoroCount?: number; history?: { completedAt: number }[] }, now = Date.now()) {
  if (typeof saved.sessionDay === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(saved.sessionDay)) return saved.sessionDay;
  if (typeof saved.deadline === 'number' && Number.isFinite(saved.deadline)) {
    const mode = saved.mode === 'shortBreak' || saved.mode === 'longBreak' ? saved.mode : 'pomodoro';
    const duration = saved.settings?.[mode] ?? 1500;
    return localDay(saved.deadline - duration * 1000);
  }
  if (saved.mode === 'shortBreak' || saved.mode === 'longBreak' || (saved.pomodoroCount ?? 0) > 0) {
    const latest = (saved.history ?? []).reduce((latest, session) => Number.isFinite(session.completedAt) ? Math.max(latest, session.completedAt) : latest, 0);
    if (latest) return localDay(latest);
  }
  return localDay(now);
}
