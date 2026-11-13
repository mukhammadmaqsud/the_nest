import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const compiled = ts.transpileModule(readFileSync(new URL('../src/lib/api.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText.replaceAll("'@/i18n'", JSON.stringify(new URL('../src/i18n/index.ts', import.meta.url).href));
const client = name => import(`data:text/javascript;base64,${Buffer.from(compiled + '\n// ' + name).toString('base64')}`);
const json = (value, status = 200) => new Response(JSON.stringify(value), { status });
const fetchBefore = globalThis.fetch;
const navigatorBefore = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
try {
  for (const status of [429, 503]) {
    const api = await client('csrf-unavailable-' + status);
    globalThis.fetch = async () => new Response('{}', { status, headers: { 'Retry-After': '15' } });
    await assert.rejects(api.restoreSession(), error => error.status === status && error.retryAfter === 15,
      'bootstrap failure preserves Retry-After before refresh can start');
  }
  for (const html of [false, true]) {
    const api = await client('stale-csrf-' + html);
    let tokens = 0, operations = 0;
    globalThis.fetch = async (url, options) => {
      if (url.endsWith('/csrf/')) return json({ csrfToken: 'csrf-' + ++tokens });
      operations++;
      if (operations === 1) return html ? new Response('<h1>CSRF verification failed. Request aborted.</h1>', { status: 403 }) : json({ detail: 'CSRF verification failed. Reload and retry.' }, 403);
      assert.equal(options.headers.get('X-CSRFToken'), 'csrf-2');
      assert.equal(options.body, '{"email":"learner@example.com","password":"unchanged"}');
      return json({ signedIn: true });
    };
    assert.deepEqual(await api.api('/auth/login/', { method: 'POST', body: '{"email":"learner@example.com","password":"unchanged"}' }), { signedIn: true });
    assert.equal(operations, 2); assert.equal(tokens, 2);
  }
  {
    const api = await client('permanent-csrf'); let operations = 0;
    globalThis.fetch = async url => url.endsWith('/csrf/') ? json({ csrfToken: 'fresh' }) : (operations++, json({ detail: 'CSRF verification failed.' }, 403));
    await assert.rejects(api.api('/auth/login/', { method: 'POST', body: '{}' }), error => error.status === 403);
    assert.equal(operations, 2, 'CSRF recovery is bounded to one retry');
  }
  {
    const api = await client('permission-denied'); let operations = 0;
    globalThis.fetch = async url => url.endsWith('/csrf/') ? json({ csrfToken: 'fresh' }) : (operations++, json({ detail: 'Forbidden.' }, 403));
    await assert.rejects(api.api('/me/', { method: 'PATCH', body: '{}' }), error => error.status === 403);
    assert.equal(operations, 1, 'permission failures must never replay writes');
  }
  {
    const api = await client('account-switch'); let resolveToken, tokens = 0, writes = 0;
    api.setAccessToken('alice-token', 'alice');
    globalThis.fetch = async url => {
      if (url.endsWith('/csrf/')) { if (++tokens === 1) return json({ csrfToken: 'old' }); return new Promise(resolve => { resolveToken = resolve; }); }
      writes++; return json({ detail: 'CSRF verification failed.' }, 403);
    };
    const pending = api.api('/me/', { method: 'PATCH', body: '{"bio":"Alice only"}' });
    const rejected = assert.rejects(pending, error => error.status === 401);
    while (!resolveToken) await new Promise(resolve => setImmediate(resolve));
    api.setAccessToken('bob-token', 'bob'); resolveToken(json({ csrfToken: 'new' })); await rejected;
    assert.equal(writes, 1, 'a recovered CSRF token cannot replay a previous account write');
  }
  {
    let queue = Promise.resolve(), cookie = 0, rotations = 0;
    Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { locks: { request(name, work) { assert.equal(name, 'anordesk-session-refresh'); const next = queue.then(work); queue = next.catch(() => {}); return next; } } } });
    globalThis.fetch = async url => {
      if (url.endsWith('/csrf/')) return json({ csrfToken: 'same-cookie' });
      assert.ok(url.endsWith('/refresh/'));
      const presented = cookie;
      await new Promise(resolve => setImmediate(resolve));
      if (presented !== cookie) return json({ detail: 'Please sign in again.' }, 401);
      rotations++; cookie++;
      return json({ accessToken: 'access-' + cookie, user: { id: 'alice' } });
    };
    const one = await client('tab-one'), two = await client('tab-two');
    const sessions = await Promise.all([one.restoreSession(), two.restoreSession()]);
    assert.equal(rotations, 2); assert.ok(sessions.every(session => session.user.id === 'alice'));
  }
} finally {
  globalThis.fetch = fetchBefore;
  if (navigatorBefore) Object.defineProperty(globalThis, 'navigator', navigatorBefore); else delete globalThis.navigator;
}
console.log('PASS: stale JSON/HTML CSRF recovery, bounded retries, no permission or cross-account write replay, and serialized two-tab refresh rotation');
