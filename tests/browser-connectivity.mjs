import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { t } from '../src/i18n/index.ts';

const source = ts.transpileModule(readFileSync(new URL('../src/lib/api.ts', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText.replaceAll("'@/i18n'", JSON.stringify(new URL('../src/i18n/index.ts', import.meta.url).href));
const client = name => import('data:text/javascript;base64,' + Buffer.from(source + '\n// ' + name).toString('base64'));
const original = { fetch, timeout: AbortSignal.timeout, any: AbortSignal.any, setTimeout, clearTimeout,
  navigator: Object.getOwnPropertyDescriptor(globalThis, 'navigator') };
const browser = value => Object.defineProperty(globalThis, 'navigator', { configurable: true, value });
const json = value => new Response(JSON.stringify(value), { headers: { 'Content-Type': 'application/json' } });
const session = { accessToken: 'synthetic', user: { id: 'alice' } };
try {
  browser({ onLine: false });
  const api = await client('false-offline');
  const requests = [];
  globalThis.fetch = async url => {
    requests.push(url);
    return json(url.endsWith('/csrf/') ? { csrfToken: 'csrf' } : url.endsWith('/refresh/') ? session : { enabled: true });
  };
  assert.equal((await api.api('/auth/google/config/')).enabled, true);
  assert.equal((await api.restoreSession()).user.id, 'alice');
  assert.deepEqual(requests, ['/api/auth/google/config/', '/api/auth/csrf/', '/api/auth/refresh/']);

  for (const feature of ['timeout', 'any']) {
    AbortSignal.timeout = feature === 'timeout' ? undefined : original.timeout;
    AbortSignal.any = feature === 'any' ? undefined : original.any;
    const api = await client('fallback-' + feature);
    let calls = 0, attached = 0, detached = 0;
    const caller = new AbortController();
    const add = caller.signal.addEventListener.bind(caller.signal), remove = caller.signal.removeEventListener.bind(caller.signal);
    caller.signal.addEventListener = (...args) => { attached++; return add(...args); };
    caller.signal.removeEventListener = (...args) => { detached++; return remove(...args); };
    globalThis.fetch = async (_url, options) => {
      calls++; assert.ok(options.signal instanceof AbortSignal); return json({ ok: true });
    };
    assert.deepEqual(await api.api('/auth/google/config/', { signal: caller.signal }), { ok: true });
    assert.equal(calls, 1); assert.equal(attached, detached, 'fallback releases caller abort listeners');
    globalThis.fetch = (_url, options) => new Promise((_resolve, reject) => {
      calls++;
      options.signal.addEventListener('abort', () => reject(new DOMException('Cancelled', 'AbortError')), { once: true });
    });
    const pending = api.api('/auth/google/config/', { signal: caller.signal });
    caller.abort();
    await assert.rejects(pending, error => error.status === 0);
    assert.equal(calls, 2, 'cancellation never replays a request');
    assert.equal(attached, detached);
  }

  // Exercise the fallback deadline without waiting twenty real seconds.
  AbortSignal.timeout = undefined;
  let expire, cancelled = 0, attempts = 0;
  globalThis.setTimeout = (callback, delay) => { assert.equal(delay, 20_000); expire = callback; return 123; };
  globalThis.clearTimeout = id => { if (id === 123) cancelled++; };
  const deadline = await client('fallback-deadline');
  globalThis.fetch = (_url, options) => new Promise((_resolve, reject) => {
    attempts++;
    options.signal.addEventListener('abort', () => reject(new DOMException('Cancelled', 'AbortError')), { once: true });
  });
  const pending = deadline.api('/auth/google/config/');
  expire();
  await assert.rejects(pending, error => error.status === 0 && error.message === t('error.timeout'));
  assert.equal(attempts, 1); assert.equal(cancelled, 1);
  globalThis.fetch = async (_url, options) => new Response(new ReadableStream({
    start(controller) { options.signal.addEventListener('abort', () => controller.error(new DOMException('Body stalled', 'AbortError')), { once: true }); },
  }));
  const stalledBody = (await client('fallback-stalled-body')).api('/auth/google/config/');
  expire();
  await assert.rejects(stalledBody, error => error.status === 0 && error.message === t('error.timeout'));
  assert.equal(cancelled, 2, 'body timeout also releases its timer');
  globalThis.setTimeout = original.setTimeout; globalThis.clearTimeout = original.clearTimeout;
  AbortSignal.timeout = original.timeout; AbortSignal.any = original.any;

  for (const getter of [false, true]) {
    let rotations = 0;
    const denied = () => { throw new DOMException('Blocked by browser policy', 'SecurityError'); };
    browser(getter ? Object.defineProperty({}, 'locks', { get: denied }) : { locks: { request: denied } });
    globalThis.fetch = async url => {
      if (url.endsWith('/csrf/')) return json({ csrfToken: 'csrf' });
      rotations++; return json(session);
    };
    assert.equal((await (await client('denied-lock-' + getter)).restoreSession()).user.id, 'alice');
    assert.equal(rotations, 1, 'a denied optional lock still permits exactly one refresh');
  }
  let rotations = 0;
  browser({ locks: { async request(_key, work) { await work(); throw new DOMException('Late failure', 'SecurityError'); } } });
  globalThis.fetch = async url => { if (url.endsWith('/csrf/')) return json({ csrfToken: 'csrf' }); rotations++; return json(session); };
  await assert.rejects((await client('lock-failed-after-rotation')).restoreSession(), error => error.name === 'SecurityError');
  assert.equal(rotations, 1, 'a completed refresh is never replayed after lock failure');
  const storage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  try {
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw new DOMException('Storage denied', 'SecurityError'); } });
    const i18n = await import(new URL('../src/i18n/index.ts?denied-storage', import.meta.url).href);
    assert.equal(i18n.language, 'uz', 'storage denial cannot abort startup before auth is mounted');
  } finally {
    if (storage) Object.defineProperty(globalThis, 'localStorage', storage); else delete globalThis.localStorage;
  }
} finally {
  globalThis.fetch = original.fetch; AbortSignal.timeout = original.timeout; AbortSignal.any = original.any;
  globalThis.setTimeout = original.setTimeout; globalThis.clearTimeout = original.clearTimeout;
  if (original.navigator) Object.defineProperty(globalThis, 'navigator', original.navigator); else delete globalThis.navigator;
}
console.log('PASS: false offline hints, missing timeout/any, bounded deadlines, caller cancellation, denied locks and no refresh replay');
