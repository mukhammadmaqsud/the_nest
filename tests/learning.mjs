import assert from 'node:assert/strict';
import { youtubeId, secureMediaUrl } from '../src/modules/courses/video.ts';
import { mergeProgress } from '../src/modules/courses/progress.ts';
import { learningReturn, rememberLearningReturn, clearLearningReturn } from '../src/lib/learningReturn.ts';

const id = 'dQw4w9WgXcQ';
for (const url of [`https://www.youtube.com/watch?v=${id}&t=20`, `https://youtu.be/${id}`, `https://m.youtube.com/shorts/${id}`, `https://www.youtube-nocookie.com/embed/${id}`, `https://youtube.com/live/${id}`]) assert.equal(youtubeId(url), id);
for (const url of ['https://youtube.com/watch?v=bad', 'http://youtube.com/watch?v=' + id, 'https://youtube.com.evil.test/watch?v=' + id, 'javascript:alert(1)', 'https://example.com/video.mp4']) assert.equal(youtubeId(url), null);
for (const url of ['javascript:alert(1)', 'http://example.com/video.mp4', 'data:video/mp4;base64,AA', 'https://name:password@example.com/video.mp4']) assert.equal(secureMediaUrl(url), null);
assert.equal(secureMediaUrl('https://cdn.example.com/video.mp4?token=example'), 'https://cdn.example.com/video.mp4?token=example');
const local = { revision: 1, positionSeconds: 100, durationSeconds: 600, completed: true };
const remote = { revision: 2, positionSeconds: 140, durationSeconds: 600, completed: false };
assert.deepEqual(mergeProgress(local, remote), { revision: 2, positionSeconds: 140, durationSeconds: 600, completed: true });
assert.equal(mergeProgress(remote, local).positionSeconds, 140);
const storage = new Map();
globalThis.sessionStorage = { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key) };
for (const path of ['//evil.example', 'https://evil.example', '/app/norpad', '/marketplace/1?next=//evil.example', '/marketplace/0']) { clearLearningReturn(); rememberLearningReturn(path); assert.equal(learningReturn(), null); }
rememberLearningReturn('/marketplace/42'); assert.equal(learningReturn(), '/marketplace/42');
clearLearningReturn(); rememberLearningReturn('/app/marketplace/7'); assert.equal(learningReturn(), '/app/marketplace/7');
clearLearningReturn(); assert.equal(learningReturn(), null);
delete globalThis.sessionStorage;
console.log('PASS: media URL validation, YouTube variants, conflict merge and safe course return after sign-in');

// Exercise retrying an inactive lesson's outbox after navigating elsewhere.
const { readFileSync } = await import('node:fs');
const { default: ts } = await import('typescript');
const dataModule = code => `data:text/javascript;base64,${Buffer.from(code).toString('base64')}`;
const apiModule = dataModule('export class ApiError extends Error { constructor(status, details) { super("request"); this.status=status; this.details=details; } } export const api=(...args)=>globalThis.__learningQueueApi(...args);');
const authModule = dataModule('export const useAuthStore={getState:()=>({user:globalThis.__learningQueueUser})};');
let code = ts.transpileModule(readFileSync(new URL('../src/modules/courses/progressQueue.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
for (const [key, value] of Object.entries({ '@/lib/api': apiModule, '@/store/useAuthStore': authModule, './progress': new URL('../src/modules/courses/progress.ts', import.meta.url).href })) code = code.replaceAll(`'${key}'`, JSON.stringify(value));
const { flushProgressQueue, parseQueuedProgress, retainProgressWriter } = await import(dataModule(code));
const { ApiError } = await import(apiModule);
const queueStorage = {};
Object.defineProperties(queueStorage, {
  getItem: { value: key => queueStorage[key] ?? null },
  setItem: { value: (key, value) => { queueStorage[key] = value; } },
  removeItem: { value: key => { delete queueStorage[key]; } },
});
globalThis.localStorage = queueStorage;
globalThis.__learningQueueUser = { id: '1' };
const inactive = 'anordesk-learning:1:7:8';
const active = 'anordesk-learning:1:9:10';
const stranger = 'anordesk-learning:2:7:8';
const queued = { revision: 1, positionSeconds: 20, durationSeconds: 600, completed: false };
for (const key of [inactive, active, stranger]) queueStorage.setItem(key, JSON.stringify(queued));
for (const invalid of [null, '{}', '{', JSON.stringify({ ...queued, positionSeconds: 86401 }), JSON.stringify({ ...queued, revision: true }), JSON.stringify({ ...queued, completed: 'yes' })]) assert.equal(parseQueuedProgress(invalid), null);
const release = retainProgressWriter(active);
const requests = [];
globalThis.__learningQueueApi = async (path, options) => { requests.push({ path, snapshot: JSON.parse(options.body) }); return queued; };
await flushProgressQueue('1', () => true);
assert.equal(requests.length, 1);
assert.equal(requests[0].path, '/learning/courses/7/lessons/8/progress/');
assert.equal(queueStorage.getItem(inactive), null, 'a departed lesson is saved and removed from the outbox');
assert.ok(queueStorage.getItem(active), 'the active player owns its writer');
assert.ok(queueStorage.getItem(stranger), 'another account outbox is untouched');
release();
let conflict = true;
globalThis.__learningQueueApi = async (path, options) => {
  const snapshot = JSON.parse(options.body);
  if (conflict) { conflict = false; throw new ApiError(409, { progress: { ...queued, revision: 4, positionSeconds: 30, completed: true } }); }
  assert.equal(snapshot.revision, 4); assert.equal(snapshot.positionSeconds, 30); assert.equal(snapshot.completed, true);
};
await flushProgressQueue('1', () => true);
assert.equal(queueStorage.getItem(active), null, 'inactive writers retry conflicts without losing completion');
queueStorage.setItem(inactive, JSON.stringify(queued));
globalThis.__learningQueueApi = async () => { throw new ApiError(0, null); };
await flushProgressQueue('1', () => true);
assert.ok(queueStorage.getItem(inactive), 'offline failures keep pending progress');
globalThis.__learningQueueUser = { id: '2' };
globalThis.__learningQueueApi = async () => assert.fail('account switch must stop the old queue');
await flushProgressQueue('1', () => true);
globalThis.__learningQueueUser = { id: '1' };
let finish, started;
const inFlight = new Promise(resolve => { started = resolve; });
globalThis.__learningQueueApi = () => { started(); return new Promise(resolve => { finish = resolve; }); };
const flushing = flushProgressQueue('1', () => true);
await inFlight;
const newer = JSON.stringify({ ...queued, positionSeconds: 45 });
queueStorage.setItem(inactive, newer); finish({}); await flushing;
assert.equal(queueStorage.getItem(inactive), newer, 'an older acknowledgement cannot erase a new queueStorage sample');
delete globalThis.localStorage; delete globalThis.__learningQueueApi; delete globalThis.__learningQueueUser;
console.log('PASS: departed-lesson outbox, active writer exclusion, offline retention, conflict retry, account isolation and in-flight updates');
