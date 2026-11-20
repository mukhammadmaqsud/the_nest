import assert from 'node:assert/strict';
import { focusSeconds, groupSessions, sessionsInRange } from '../src/modules/timer/history.ts';

const now = new Date(2026, 10, 7, 18).getTime();
const session = (id, days, seconds = 1500) => ({ id, task: id, focusSeconds: seconds, completedAt: now - days * 86_400_000 });
const history = [session('today', 0), session('week', 6), session('month', 29, 900), session('old', 30)];

assert.deepEqual(sessionsInRange(history, 7, now).map(item => item.id), ['today', 'week']);
assert.deepEqual(sessionsInRange(history, 30, now).map(item => item.id), ['today', 'week', 'month']);
assert.equal(sessionsInRange(history, 'all', now).length, 4);
assert.equal(focusSeconds(history), 5400);
assert.deepEqual(groupSessions([session('one', 0), session('two', 0), session('three', 6)]).map(group => group.sessions.map(item => item.id)), [['one', 'two'], ['three']]);
console.log('PASS: bounded Timer preview, date ranges, grouped history and aggregate focus totals');
