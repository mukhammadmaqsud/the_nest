import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const moduleUrl = source => `data:text/javascript;base64,${Buffer.from(source).toString('base64')}`;
const mock = { restore: null, api: async () => undefined, token: null };
globalThis.__sessionTest = mock;
const apiStub = moduleUrl(`
export class ApiError extends Error { constructor(message, status) { super(message); this.status = status; } }
export const restoreSession = () => globalThis.__sessionTest.restore();
export const api = (...args) => globalThis.__sessionTest.api(...args);
export const setAccessToken = token => { globalThis.__sessionTest.token = token; globalThis.__sessionTest.tokenHandler?.(token); };
export const setAccessTokenHandler = handler => { globalThis.__sessionTest.tokenHandler = handler; };
export const setSessionExpiredHandler = handler => { globalThis.__sessionTest.expiredHandler = handler; };
`);
const { ApiError } = await import(apiStub);
const compiled = ts.transpileModule(readFileSync(new URL('../src/store/useAuthStore.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText
  .replaceAll("'zustand'", JSON.stringify(import.meta.resolve('zustand')))
  .replaceAll("'@/i18n'", JSON.stringify(new URL('../src/i18n/index.ts', import.meta.url).href))
  .replaceAll("'@/lib/api'", JSON.stringify(apiStub));
const { useAuthStore: store } = await import(moduleUrl(compiled));
const session = { accessToken: 'restored-token', user: { id: 'alice', role: 'STUDENT', profile: { onboardingComplete: true } } };
try {
  let complete, calls = 0;
  mock.restore = () => { calls++; return new Promise(resolve => { complete = resolve; }); };
  const first = store.getState().initialize();
  assert.equal(store.getState().initialize(), first, 'concurrent startup shares one refresh request');
  assert.equal(calls, 1);
  assert.equal(store.getState().isInitializing, true);
  assert.equal(store.getState().isLoading, true);
  complete(session);
  await first;
  assert.equal(store.getState().isAuthenticated, true);
  assert.equal(store.getState().isInitializing, false);
  assert.equal(store.getState().user.id, 'alice');

  calls = 0;
  mock.restore = async () => { calls++; throw new ApiError('offline', 0); };
  await store.getState().initialize();
  assert.equal(calls, 3, 'transient startup errors retry before offering manual retry');
  assert.equal(store.getState().isAuthenticated, true, 'temporary connection failures preserve an existing session');
  assert.equal(store.getState().user.id, 'alice');
  assert.ok(store.getState().sessionError);
  assert.equal(store.getState().isLoading, false);

  mock.restore = () => new Promise(resolve => { complete = resolve; });
  const retry = store.getState().initialize();
  assert.equal(store.getState().isLoading, true);
  assert.equal(store.getState().sessionError, null);
  complete(session);
  await retry;
  assert.equal(store.getState().isAuthenticated, true);

  calls = 0;
  mock.restore = async () => { calls++; throw new ApiError('expired', 401); };
  await store.getState().initialize();
  assert.equal(calls, 1, 'missing or expired cookie is not retried');
  assert.equal(store.getState().user, null);
  assert.equal(store.getState().isAuthenticated, false);
  assert.equal(store.getState().sessionError, null);
  assert.equal(mock.token, null);

  // A fresh page with a sleeping backend offers retry rather than anonymous landing.
  calls = 0;
  mock.restore = async () => { calls++; throw new ApiError('unavailable', 503); };
  await store.getState().initialize();
  assert.equal(calls, 3);
  assert.ok(store.getState().sessionError);

  mock.restore = () => new Promise(resolve => { complete = resolve; });
  const late = store.getState().initialize();
  await store.getState().logout();
  complete(session);
  await late;
  assert.equal(store.getState().isAuthenticated, false, 'late restoration cannot resurrect a logged-out user');
  assert.equal(store.getState().user, null);
  assert.equal(store.getState().sessionError, null);
  assert.equal(store.getState().isLoading, false);
} finally { delete globalThis.__sessionTest; }
console.log('PASS: restored sessions, shared startup request, offline/server retries, expired cookies and logout races');
