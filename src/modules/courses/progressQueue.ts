import { api, ApiError } from '@/lib/api';
import { useAuthStore } from '@/store/useAuthStore';
import { mergeProgress, type ProgressSnapshot } from './progress';

const active = new Map<string, number>();
let cursor = 0;
export const progressQueuePrefix = (userId: string) => `anordesk-learning:${userId}:`;

export function parseQueuedProgress(raw: string | null): ProgressSnapshot | null {
  try {
    const value = JSON.parse(raw ?? 'null');
    return value &&
      Number.isInteger(value.revision) &&
      value.revision >= 0 &&
      value.revision < 2 ** 31 &&
      [value.positionSeconds, value.durationSeconds].every(
        (number) => Number.isInteger(number) && number >= 0 && number <= 86400,
      ) &&
      typeof value.completed === 'boolean'
      ? value
      : null;
  } catch {
    return null;
  }
}

export function retainProgressWriter(key: string) {
  active.set(key, (active.get(key) ?? 0) + 1);
  return () => {
    const count = (active.get(key) ?? 1) - 1;
    if (count) active.set(key, count);
    else active.delete(key);
  };
}

export async function flushProgressQueue(userId: string, alive: () => boolean) {
  const prefix = progressQueuePrefix(userId);
  let keys: string[];
  try {
    keys = Object.keys(localStorage).filter((key) => key.startsWith(prefix) && !active.has(key));
  } catch {
    return;
  }
  const start = keys.length ? cursor % keys.length : 0;
  const batch = [...keys.slice(start), ...keys.slice(0, start)].slice(0, 3);
  cursor += batch.length;
  for (const key of batch) {
    const ids = /^([1-9]\d{0,18}):([1-9]\d{0,18})$/.exec(key.slice(prefix.length));
    if (!ids) continue;
    for (let attempt = 0; attempt < 3; attempt++) {
      if (!alive() || useAuthStore.getState().user?.id !== userId) return;
      if (active.has(key)) break;
      let raw: string | null;
      try {
        raw = localStorage.getItem(key);
      } catch {
        return;
      }
      const snapshot = parseQueuedProgress(raw);
      if (!snapshot) break;
      try {
        await api(`/learning/courses/${ids[1]}/lessons/${ids[2]}/progress/`, {
          method: 'PUT',
          body: JSON.stringify(snapshot),
        });
        if (localStorage.getItem(key) === raw) localStorage.removeItem(key);
        break;
      } catch (error) {
        const remote =
          error instanceof ApiError && error.status === 409
            ? (error.details as { progress?: ProgressSnapshot } | null)?.progress
            : null;
        if (remote && !active.has(key)) {
          try {
            if (localStorage.getItem(key) === raw)
              localStorage.setItem(key, JSON.stringify(mergeProgress(snapshot, remote)));
          } catch {
            break;
          }
        } else break;
      }
    }
  }
}
