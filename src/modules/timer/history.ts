export type HistoryRange = 7 | 30 | 'all';
export interface HistorySession { id: string; task: string; focusSeconds: number; completedAt: number }

function dayKey(timestamp: number) {
  const date = new Date(timestamp);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function sessionsInRange<T extends HistorySession>(sessions: T[], range: HistoryRange, now = Date.now()) {
  if (range === 'all') return sessions;
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - range + 1);
  return sessions.filter(session => session.completedAt >= start.getTime());
}

export function groupSessions<T extends HistorySession>(sessions: T[]) {
  const groups = new Map<string, T[]>();
  for (const session of sessions) {
    const day = dayKey(session.completedAt);
    groups.set(day, [...(groups.get(day) ?? []), session]);
  }
  return [...groups.entries()].map(([day, items]) => ({ day, sessions: items }));
}

export function focusSeconds(sessions: HistorySession[]) {
  return sessions.reduce((total, session) => total + session.focusSeconds, 0);
}
