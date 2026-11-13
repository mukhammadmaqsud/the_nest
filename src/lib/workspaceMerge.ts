// Three-way merge: unchanged local values follow the server; independent edits survive.
// Concurrent edits to the same note retain a second, visible copy instead of losing text.
type Item = Record<string, unknown> & { id: string };
function ordered(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(ordered);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([key, entry]) => [key, ordered(entry)]));
  return value;
}
export const stableSerialize = (value: unknown) => JSON.stringify(ordered(value));
const equal = (a: unknown, b: unknown) => stableSerialize(a) === stableSerialize(b);
const object = (value: unknown): Record<string, unknown> => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
const items = (value: unknown): Item[] => Array.isArray(value) ? value as Item[] : [];
function mergeValue(base: unknown, local: unknown, remote: unknown): unknown {
  if (equal(local, base)) return remote;
  if (equal(remote, base) || equal(local, remote)) return local;
  if (local && remote && typeof local === 'object' && typeof remote === 'object' && !Array.isArray(local) && !Array.isArray(remote)) {
    const b = object(base), l = object(local), r = object(remote);
    return Object.fromEntries([...new Set([...Object.keys(l), ...Object.keys(r)])].map(key => [key, mergeValue(b[key], l[key], r[key])]));
  }
  return local;
}
function recoveryId(note: Item) {
  let hash = 2166136261;
  for (const character of JSON.stringify([note.title, note.content, note.notebookId])) hash = Math.imul(hash ^ character.charCodeAt(0), 16777619);
  return `${note.id.slice(0, 150)}-recovered-${(hash >>> 0).toString(16)}`;
}
function mergeItems(base: unknown, local: unknown, remote: unknown, recoverNotes = false, recoveryLabel = 'Recovered copy'): Item[] {
  const b = new Map(items(base).map(item => [item.id, item]));
  const l = new Map(items(local).map(item => [item.id, item]));
  const r = new Map(items(remote).map(item => [item.id, item]));
  const result = new Map<string, Item>();
  for (const id of new Set([...l.keys(), ...r.keys()])) {
    const old = b.get(id), left = l.get(id), right = r.get(id);
    if (equal(left, old)) { if (right) result.set(id, right); continue; }
    if (equal(right, old) || equal(left, right)) { if (left) result.set(id, left); continue; }
    if (!left || !right) { result.set(id, (left ?? right)!); continue; }
    const conflictingText = ['title', 'content', 'notebookId'].some(key => !equal(left[key], old?.[key]) && !equal(right[key], old?.[key]) && !equal(left[key], right[key]));
    if (recoverNotes && conflictingText) {
      result.set(id, right);
      const copyId = recoveryId(left);
      result.set(copyId, { ...left, id: copyId, title: `${left.title || recoveryLabel} (${recoveryLabel})` });
    } else result.set(id, mergeValue(old, left, right) as Item);
  }
  return [...result.values()];
}
export function mergeWorkspace<T>(base: Partial<T>, local: Partial<T>, remote: Partial<T>, recoveryLabel = 'Recovered copy'): Partial<T> {
  const b = object(base), l = object(local), r = object(remote);
  const bp = object(b.norpad), lp = object(l.norpad), rp = object(r.norpad);
  const notebooks = mergeItems(bp.notebooks, lp.notebooks, rp.notebooks);
  const notebookIds = new Set(notebooks.map(item => item.id));
  const notes = mergeItems(bp.notes, lp.notes, rp.notes, true, recoveryLabel).map(note => ({ ...note, notebookId: notebookIds.has(note.notebookId as string) ? note.notebookId : null }));
  const bt = object(b.timer), lt = object(l.timer), rt = object(r.timer);
  const runtimeKeys = ['sessionDay', 'mode', 'isRunning', 'hasStarted', 'deadline', 'remainingMs', 'timeLeft', 'pomodoroCount', 'task', 'settings', 'dailyGoalMinutes'];
  const runtime = (value: Record<string, unknown>) => Object.fromEntries(runtimeKeys.map(key => [key, key === 'timeLeft' && value.isRunning ? 0 : value[key]]));
  const timer = { ...object(mergeValue(bt, lt, rt)) };
  const selectedRuntime = equal(runtime(lt), runtime(bt)) ? rt : lt;
  for (const key of runtimeKeys) if (key in selectedRuntime) timer[key] = selectedRuntime[key];
  timer.history = mergeItems(bt.history, lt.history, rt.history);
  const totals: Record<string, unknown> = {};
  const localTotals = object(lt.dailyTotals), remoteTotals = object(rt.dailyTotals);
  for (const day of new Set([...Object.keys(localTotals), ...Object.keys(remoteTotals)])) {
    const left = object(localTotals[day]), right = object(remoteTotals[day]);
    totals[day] = { focusSeconds: Math.max(Number(left.focusSeconds) || 0, Number(right.focusSeconds) || 0), completedSessions: Math.max(Number(left.completedSessions) || 0, Number(right.completedSessions) || 0) };
  }
  const historyTotals: Record<string, { focusSeconds: number; completedSessions: number }> = {};
  for (const session of items(timer.history)) {
    const date = new Date(Number(session.completedAt));
    if (!Number.isFinite(date.getTime())) continue;
    const day = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    const total = historyTotals[day] ??= { focusSeconds: 0, completedSessions: 0 };
    total.focusSeconds += Number(session.focusSeconds) || 0; total.completedSessions++;
  }
  for (const [day, total] of Object.entries(historyTotals)) {
    const existing = object(totals[day]);
    totals[day] = { focusSeconds: Math.max(Number(existing.focusSeconds) || 0, total.focusSeconds), completedSessions: Math.max(Number(existing.completedSessions) || 0, total.completedSessions) };
  }
  timer.dailyTotals = totals;
  const localActive = items(lp.notes).find(note => note.id === lp.activeNoteId);
  const recoveredActive = localActive ? recoveryId(localActive) : null;
  const activeNoteId = recoveredActive && notes.some(note => note.id === recoveredActive) ? recoveredActive : notes.some(note => note.id === lp.activeNoteId) ? lp.activeNoteId : null;
  return { norpad: { ...object(mergeValue(bp, lp, rp)), notebooks, notes, onboardingVersion: Math.max(Number(lp.onboardingVersion) || 0, Number(rp.onboardingVersion) || 0), activeNoteId, activeNotebookId: notebookIds.has(lp.activeNotebookId as string) ? lp.activeNotebookId : null }, timer } as unknown as Partial<T>;
}
