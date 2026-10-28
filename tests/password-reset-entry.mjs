import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const source = ts.transpileModule(readFileSync(new URL('../src/lib/passwordResetEntry.ts', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const entry = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);
const previousWindow = globalThis.window;
try {
  const state = { idx: 1 }, location = { pathname: '/auth/reset', search: '?app=1', hash: '#' + 'a'.repeat(43) };
  let notifications = 0;
  globalThis.window = { location, history: { state, replaceState(value, _title, url) {
    assert.equal(value, state, 'router history state is preserved');
    assert.equal(url, '/auth/reset?app=1', 'proof is removed from the URL immediately');
    location.hash = '';
  } } };
  const stop = entry.watchResetEntry(() => notifications++);
  entry.capturePasswordResetEntry();
  assert.deepEqual(entry.passwordResetEntry(), { token: 'a'.repeat(43), invalid: false });
  assert.equal(entry.resetEntryRevision(), 1);
  assert.equal(notifications, 1);
  entry.clearPasswordResetEntry();
  assert.equal(entry.passwordResetEntry().token, null, 'proof is cleared after the HttpOnly exchange');
  entry.capturePasswordResetEntry();
  assert.equal(notifications, 1, 'a reload without a fragment uses its cookie');
  location.hash = '#malformed'; entry.capturePasswordResetEntry();
  assert.deepEqual(entry.passwordResetEntry(), { token: null, invalid: true });
  stop(); location.hash = '#' + 'b'.repeat(43); entry.capturePasswordResetEntry();
  assert.equal(notifications, 2, 'unmounted consumers are unsubscribed');
  location.pathname = '/'; location.hash = '#features'; entry.capturePasswordResetEntry();
  assert.equal(location.hash, '#features', 'normal navigation anchors are preserved');
  const main = readFileSync(new URL('../src/main.tsx', import.meta.url), 'utf8');
  assert.ok(main.indexOf('capturePasswordResetEntry();') < main.indexOf('<Analytics />'), 'proof is stripped before analytics mounts');
} finally {
  if (previousWindow === undefined) delete globalThis.window;
  else globalThis.window = previousWindow;
}
console.log('PASS: memory-only reset proof, URL removal, router state, malformed links, subscriptions and normal anchors');
