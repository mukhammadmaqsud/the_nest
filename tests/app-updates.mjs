import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createAppUpdates, fetchAppVersion, watchAppUpdates } from '../src/lib/appUpdates.ts';

let nextVersion = 'build-one';
let fetches = 0;
const actions = [];
const updates = createAppUpdates({ currentVersion: 'build-one', fetchVersion: async () => { fetches++; return nextVersion; }, beforeReload: async () => { actions.push('saved'); }, reload: () => { actions.push('reload'); } });
let notifications = 0;
const unsubscribe = updates.subscribe(() => { notifications++; });
assert.equal(await updates.check(), true);
assert.equal(updates.getSnapshot().availableVersion, null);
nextVersion = 'build-two';
await updates.check();
assert.equal(updates.getSnapshot().availableVersion, 'build-two');
assert.deepEqual(actions, [], 'discovering an update must never reload the app or discard a draft');
assert.ok(notifications > 0);
unsubscribe();
await updates.refresh();
assert.deepEqual(actions, ['saved', 'reload'], 'pending notes must save before an intentional reload');
assert.equal(fetches, 3, 'manual refresh verifies connectivity and the currently published version');

let completeFetch;
let finishSave;
let requests = 0;
let reloads = 0;
const pendingVersion = new Promise(resolve => { completeFetch = resolve; });
const pendingSave = new Promise(resolve => { finishSave = resolve; });
const shared = createAppUpdates({ currentVersion: 'one', fetchVersion: async () => { requests++; return pendingVersion; }, beforeReload: () => pendingSave, reload: () => { reloads++; } });
const firstCheck = shared.check();
assert.equal(shared.check(), firstCheck, 'simultaneous focus and manual checks share one request');
const firstRefresh = shared.refresh();
assert.equal(shared.refresh(), firstRefresh, 'repeated taps cannot reload twice');
completeFetch('two');
await firstCheck;
assert.equal(reloads, 0, 'the save is still in progress');
finishSave();
await firstRefresh;
assert.equal(requests, 1);
assert.equal(reloads, 1);

for (const [failure, expected] of [['unsaved', 'unsaved'], ['server save failed', 'save']]) {
  const blocked = createAppUpdates({ currentVersion: 'one', fetchVersion: async () => 'two', beforeReload: async () => { throw new Error(failure); }, reload: () => assert.fail('failed/unsaved changes cannot be discarded') });
  await blocked.refresh();
  assert.equal(blocked.getSnapshot().error, expected);
  assert.equal(blocked.getSnapshot().reloading, false);
}
let offline = false;
const connectivity = createAppUpdates({ currentVersion: 'one', fetchVersion: () => { if (offline) throw new Error('offline'); return Promise.resolve('two'); }, beforeReload: async () => assert.fail('offline refresh must not proceed'), reload: () => assert.fail('offline refresh must not reload') });
await connectivity.check();
offline = true;
await connectivity.refresh();
assert.equal(connectivity.getSnapshot().availableVersion, 'two');
assert.equal(connectivity.getSnapshot().error, 'check');
assert.equal(connectivity.getSnapshot().checking, false);
offline = false;
assert.equal(await connectivity.check(), true, 'a failed request remains retryable');

const originalFetch = globalThis.fetch;
try {
  globalThis.fetch = async (url, options) => {
    assert.equal(url, '/app-version.json');
    assert.equal(options.credentials, 'omit', 'a public version check must never carry account credentials');
    assert.equal(options.cache, 'no-store');
    assert.ok(options.signal instanceof AbortSignal);
    return Response.json({ version: 'new-build' });
  };
  assert.equal(await fetchAppVersion(), 'new-build');
  for (const response of [new Response('<html>SPA fallback</html>', { headers: { 'Content-Type': 'text/html' } }),
    Response.json({ version: 'bad version' }), Response.json({ version: 42 }), Response.json({}),
    Response.json({ version: 'x'.repeat(81) }), Response.json({}, { status: 503 })]) {
    globalThis.fetch = async () => response;
    await assert.rejects(fetchAppVersion(), 'invalid/offline responses must not advertise a working update');
  }
} finally { globalThis.fetch = originalFetch; }

const originalNow = Date.now;
let now = 100_000;
Date.now = () => now;
try {
  const fakeWindow = new EventTarget();
  const fakeDocument = new EventTarget();
  fakeWindow.navigator = { onLine: true };
  fakeDocument.visibilityState = 'visible';
  let interval;
  let cleared = false;
  fakeWindow.setInterval = (callback, delay) => { assert.equal(delay, 300_000); interval = callback; return 1; };
  fakeWindow.clearInterval = () => { cleared = true; };
  let checks = 0;
  const stop = watchAppUpdates(async () => { checks++; return true; }, fakeWindow, fakeDocument);
  assert.equal(checks, 1);
  fakeWindow.dispatchEvent(new Event('focus'));
  fakeWindow.dispatchEvent(new Event('pageshow'));
  assert.equal(checks, 1, 'duplicate wake events are throttled');
  now += 31_000;
  fakeDocument.visibilityState = 'hidden';
  interval();
  assert.equal(checks, 1, 'background apps must not poll');
  fakeDocument.visibilityState = 'visible';
  fakeWindow.navigator.onLine = false;
  fakeWindow.dispatchEvent(new Event('focus'));
  assert.equal(checks, 2, 'a false offline hint does not block a bounded update probe');
  fakeWindow.navigator.onLine = true;
  fakeWindow.dispatchEvent(new Event('online'));
  assert.equal(checks, 2);
  now += 31_000;
  fakeDocument.dispatchEvent(new Event('visibilitychange'));
  assert.equal(checks, 3);
  stop();
  now += 31_000;
  fakeWindow.dispatchEvent(new Event('focus'));
  assert.equal(checks, 3);
  assert.equal(cleared, true);
} finally { Date.now = originalNow; }

const builtVersion = JSON.parse(readFileSync(new URL('../dist/app-version.json', import.meta.url), 'utf8')).version;
const entry = readdirSync(new URL('../dist/assets/', import.meta.url)).find(file => /^index-.*\.js$/.test(file));
assert.ok(builtVersion && readFileSync(new URL(`../dist/assets/${entry}`, import.meta.url), 'utf8').includes(builtVersion), 'deployed metadata must match the running bundle version');
console.log('PASS: installed app updates, manual refresh, deferred saves, draft protection, offline retry, bounded wake checks and matching build metadata');
