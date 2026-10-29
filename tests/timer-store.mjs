import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import ts from 'typescript';

const storage = new Map();
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key) } });
globalThis.window = { localStorage: globalThis.localStorage };
// Exercise the real store without adding a test runner dependency.
const source = readFileSync(new URL('../src/store/useTimerStore.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText
  .replaceAll("'@/i18n'", JSON.stringify(new URL('../src/i18n/index.ts', import.meta.url).href))
  .replaceAll("'zustand'", JSON.stringify(import.meta.resolve('zustand')))
  .replaceAll("'zustand/middleware'", JSON.stringify(import.meta.resolve('zustand/middleware')));
const { useTimerStore: store, localDay, selectTodayFocus } = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`);
const originalNow = Date.now;
let now = new Date(2026, 8, 27, 12).getTime();
Date.now = () => now;
const s = () => store.getState();
try {
  s().start(); assert.equal(s().isRunning, false, 'empty intent is rejected');
  s().setTask('Write a chapter'); s().start();
  const deadline = s().deadline;
  s().setDailyGoal(180);
  assert.equal(s().dailyGoalMinutes, 180);
  assert.equal(s().deadline, deadline, 'changing daily goal does not restart the active timer');
  assert.equal(JSON.parse(storage.get('anordesk-timer')).state.dailyGoalMinutes, 180, 'daily goal persists');
  s().setDailyGoal(NaN);
  assert.equal(s().dailyGoalMinutes, 180, 'invalid daily goal is ignored');
  s().setDailyGoal(120);
  s().start(); assert.equal(s().deadline, deadline, 'double start cannot reset clock');
  now += 350; s().pause(); assert.equal(s().remainingMs, 1499650);
  now += 5000; s().start(); now += 650; s().tick();
  assert.equal(s().timeLeft, 1499, 'fractional pause time is preserved');
  s().setTask('Changed'); assert.equal(s().task, 'Write a chapter');
  s().updateSettings({ pomodoro: 60 }); assert.equal(s().settings.pomodoro, 1500);
  now = s().deadline + 90000; s().tick(); s().tick();
  assert.equal(s().mode, 'shortBreak');
  const focusAlert = s().completion;
  assert.equal(focusAlert.mode, 'pomodoro');
  assert.equal(focusAlert.nextMode, 'shortBreak');
  s().tick(); assert.equal(s().completion, focusAlert, 'one completion event per deadline');
  assert.ok(!('completion' in JSON.parse(storage.get('anordesk-timer')).state), 'notification events must not sync or persist as fresh alarms');
  assert.deepEqual(selectTodayFocus(s()), { focusSeconds: 1500, completedSessions: 1 });
  s().skip(); s().start(); s().skip();
  assert.equal(s().completion, null, 'skip does not raise a completion alarm');
  assert.equal(s().pomodoroCount, 1, 'skip does not earn a dot');
  assert.equal(selectTodayFocus(s()).completedSessions, 1);
  s().start(); now = s().deadline; s().pause();
  assert.equal(s().completion.mode, 'shortBreak', 'short breaks announce their own completion');
  assert.equal(s().mode, 'pomodoro', 'pause at expiry completes break');
  assert.equal(selectTodayFocus(s()).completedSessions, 1, 'break earns no focus');
  for (let i = 0; i < 3; i++) {
    s().start(); now = s().deadline; s().tick();
    if (i < 2) s().skip();
  }
  assert.equal(s().mode, 'longBreak'); assert.equal(s().pomodoroCount, 4);
  s().start(); now = s().deadline; s().tick();
  assert.equal(s().completion.mode, 'longBreak', 'long breaks also announce completion');
  s().dismissCompletion(); assert.equal(s().completion, null);
  s().setMode('longBreak');
  s().skip(); assert.equal(s().pomodoroCount, 0);
  now = new Date(2026, 8, 27, 23, 30).getTime();
  s().start(); const completionDay = localDay(s().deadline);
  now = new Date(2026, 8, 28, 1).getTime(); s().tick();
  assert.equal(s().dailyTotals[completionDay].completedSessions, 5, 'late tick credits deadline day');
  assert.equal(selectTodayFocus(s()).completedSessions, 0, 'today resets at local midnight');
  const saved = JSON.parse(storage.get('anordesk-timer')).state;
  assert.equal(saved.dailyTotals[completionDay].completedSessions, 5);
  assert.equal(saved.isRunning, false, 'idle session state persists');
  s().updateSettings({ pomodoro: NaN, shortBreak: -1, longBreak: Infinity });
  assert.deepEqual(s().settings, { pomodoro: 1500, shortBreak: 60, longBreak: 900 });
  const reload = async (id) => (await import(`data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}#${id}`)).useTimerStore;
  s().setMode('pomodoro'); s().start();
  const runningDeadline = s().deadline;
  now += 12345;
  const running = await reload('running');
  assert.equal(running.getState().isRunning, true);
  assert.equal(running.getState().deadline, runningDeadline);
  assert.equal(running.getState().timeLeft, Math.ceil((runningDeadline - now) / 1000));
  assert.equal(running.getState().task, 'Write a chapter');
  running.getState().pause();
  const pausedMs = running.getState().remainingMs;
  now += 60000;
  const paused = await reload('paused');
  assert.equal(paused.getState().isRunning, false);
  assert.equal(paused.getState().hasStarted, true);
  assert.equal(paused.getState().remainingMs, pausedMs, 'paused refresh excludes time away');
  paused.getState().start();
  now = paused.getState().deadline + 10000;
  const completed = await reload('expired');
  assert.equal(completed.getState().mode, 'shortBreak');
  assert.equal(completed.getState().isRunning, false);
  const total = selectTodayFocus(completed.getState()).completedSessions;
  assert.equal(total, 1, 'expired refresh credits session');
  const again = await reload('expired-again');
  assert.equal(selectTodayFocus(again.getState()).completedSessions, total, 'refresh cannot credit twice');
  again.getState().start(); now += 1000;
  const rest = await reload('break');
  assert.equal(rest.getState().mode, 'shortBreak');
  assert.equal(rest.getState().isRunning, true);
  assert.equal(rest.getState().timeLeft, 59);
  storage.set('anordesk-timer', JSON.stringify({ state: { settings: { pomodoro: 1800 }, task: 'Legacy task' }, version: 0 }));
  const legacy = await reload('legacy');
  assert.equal(legacy.getState().timeLeft, 1800);
  assert.equal(legacy.getState().isRunning, false);
  assert.equal(legacy.getState().task, 'Legacy task');
  console.log('PASS: reload running/paused/expired/break/legacy, intent, drift, fractional pause, completion, skip, breaks, cycle, midnight, persistence, settings');
} finally { Date.now = originalNow; }



