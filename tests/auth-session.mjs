import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const moduleUrl = source => `data:text/javascript;base64,${Buffer.from(source).toString('base64')}`;
const mock = { restore: null, api: async () => undefined, token: null };
globalThis.__sessionTest = mock;
const apiStub = moduleUrl(`
export class ApiError extends Error { constructor(message, status, details, retryAfter = null) { super(message); this.status = status; this.details = details; this.retryAfter = retryAfter; } }
export const restoreSession = () => globalThis.__sessionTest.restore();
export const api = (...args) => globalThis.__sessionTest.api(...args);
export const setAccessToken = token => { globalThis.__sessionTest.token = token; globalThis.__sessionTest.tokenHandler?.(token); };
export const setAccessTokenHandler = handler => { globalThis.__sessionTest.tokenHandler = handler; };
export const setSessionExpiredHandler = handler => { globalThis.__sessionTest.expiredHandler = handler; };
export const setLocalWorkspaceOnly = () => {};
`);
const { ApiError } = await import(apiStub);
const compiled = ts.transpileModule(readFileSync(new URL('../src/store/useAuthStore.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText
  .replaceAll("'zustand'", JSON.stringify(import.meta.resolve('zustand')))
  .replaceAll("'@/i18n'", JSON.stringify(new URL('../src/i18n/index.ts', import.meta.url).href))
  .replaceAll("'@/lib/api'", JSON.stringify(apiStub));
const withOffline = compiled.replaceAll("'@/lib/offlineIdentity'", JSON.stringify(new URL('../src/lib/offlineIdentity.ts', import.meta.url).href));
const { useAuthStore: store } = await import(moduleUrl(withOffline));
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
  assert.ok(store.getState().sessionError, 'manual retry keeps its recovery explanation visible while checking');
  complete(session);
  await retry;
  assert.equal(store.getState().isAuthenticated, true);
  assert.equal(store.getState().sessionError, null);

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

  calls = 0;
  mock.restore = async () => { calls++; throw new ApiError('CSRF failed', 403); };
  await store.getState().initialize();
  assert.equal(calls, 1, 'permanent client errors do not repeat network retries');
  assert.equal(store.getState().sessionError, 'CSRF failed', 'the actual client rejection stays distinguishable from a network error');

  mock.restore = async () => { calls++; throw new ApiError('Limited', 429, null, 30); };
  await store.getState().initialize();
  assert.equal(calls, 2, 'a server Retry-After is offered to the user rather than immediately retried');
  assert.ok(store.getState().sessionRetryAt > Date.now());
  await store.getState().initialize();
  assert.equal(calls, 2, 'manual or background retries cannot bypass Retry-After');
  store.setState({ sessionRetryAt: Date.now()-1 });
  mock.restore = async () => session;
  await store.getState().initialize();
  assert.equal(store.getState().sessionError, null);
  assert.equal(store.getState().sessionRetryAt, null);

  mock.restore = () => new Promise(resolve => { complete = resolve; });
  const late = store.getState().initialize();
  await store.getState().logout();
  complete(session);
  await late;
  assert.equal(store.getState().isAuthenticated, false, 'late restoration cannot resurrect a logged-out user');
  assert.equal(store.getState().user, null);
  assert.equal(store.getState().sessionError, null);
  assert.equal(store.getState().isLoading, false);

  // A failed explicit login cannot keep an old account looking authenticated.
  store.setState({ user: session.user, accessToken: session.accessToken, isAuthenticated: true });
  mock.api = async () => { throw new ApiError('wrong password', 401); };
  await assert.rejects(store.getState().login({ email: 'alice@example.com', password: 'incorrect' }), error => error.status === 401);
  assert.equal(store.getState().isAuthenticated, false);
  assert.equal(store.getState().user, null);
  assert.equal(store.getState().accessToken, null);
  assert.equal(mock.token, null);
  assert.equal(store.getState().isLoading, false);

  // Nor may an older refresh or sign-in overwrite the current login attempt.
  mock.restore = () => new Promise(resolve => { complete = resolve; });
  const pendingRestore = store.getState().initialize();
  await assert.rejects(store.getState().login({ email: 'alice@example.com', password: 'incorrect' }), error => error.status === 401);
  complete(session); await pendingRestore;
  assert.equal(store.getState().isAuthenticated, false);
  assert.equal(store.getState().user, null);

  let finishOldLogin;
  mock.api = () => new Promise(resolve => { finishOldLogin = resolve; });
  const oldLogin = store.getState().login({ email: 'alice@example.com', password: 'correct' });
  const staleLoginRejected = assert.rejects(oldLogin, error => error.status === 401);
  const bobSession = { accessToken: 'bob-token', user: { ...session.user, id: 'bob' } };
  mock.api = async () => bobSession;
  await store.getState().login({ email: 'bob@example.com', password: 'correct' });
  finishOldLogin(session); await staleLoginRejected;
  assert.equal(store.getState().user.id, 'bob');
  assert.equal(mock.token, 'bob-token');

  store.setState({ user: session.user, isAuthenticated: true });
  let finishProfile;
  mock.api = () => new Promise(resolve => { finishProfile = resolve; });
  const lateProfile = store.getState().updateProfile({ bio: 'old account edit' });
  const rejectedProfile = assert.rejects(lateProfile, error => error.status === 401);
  mock.api = async () => bobSession;
  await store.getState().login({ email: 'bob@example.com', password: 'correct' });
  finishProfile(session.user);
  await rejectedProfile;
  assert.equal(store.getState().user.id, 'bob', 'a late settings save cannot replace the current account');

  mock.api = () => new Promise(resolve => { finishOldLogin = resolve; });
  const loginBeforeLogout = store.getState().login({ email: 'alice@example.com', password: 'correct' });
  const loggedOutLoginRejected = assert.rejects(loginBeforeLogout, error => error.status === 401);
  mock.api = async () => undefined;
  await store.getState().logout();
  finishOldLogin(session); await loggedOutLoginRejected;
  assert.equal(store.getState().isAuthenticated, false);
  assert.equal(store.getState().user, null);
  assert.equal(mock.token, null);

  // Offline session logout must cleanly clear the local user without reaching server
  store.setState({ user: { id: 'offline-user' }, offlineSession: true, isAuthenticated: false });
  let reachedServerOnOfflineLogout = false;
  mock.api = async () => { reachedServerOnOfflineLogout = true; };
  await store.getState().logout();
  assert.equal(store.getState().user, null, 'offline logout clears user');
  assert.equal(store.getState().offlineSession, false, 'offline logout clears offlineSession');
  assert.equal(reachedServerOnOfflineLogout, false, 'offline logout does not call server');

  mock.api = () => new Promise(resolve => { finishOldLogin = resolve; });
  const loginBeforeFailedLogout = store.getState().login({ email: 'alice@example.com', password: 'correct' });
  const cancelledLoginRejected = assert.rejects(loginBeforeFailedLogout, error => error.status === 401);
  mock.api = async () => { throw new ApiError('offline', 0); };
  await assert.rejects(store.getState().logout(), error => error.status === 0);
  finishOldLogin(session); await cancelledLoginRejected;
  assert.equal(store.getState().isAuthenticated, false);
  assert.equal(store.getState().isLoading, false, 'failed logout must not leave a superseded sign-in loading forever');
  calls = 0;
  mock.restore = async () => { calls++; throw new ApiError('Two devices are connected', 409, { code: 'device_limit' }); };
  await store.getState().initialize();
  assert.equal(calls, 1, 'a full device limit does not trigger transient-network retries');
  assert.equal(store.getState().sessionError, 'Two devices are connected');
  assert.equal(store.getState().isLoading, false);

  mock.api = async (path, options) => {
    assert.equal(path, '/auth/devices/recovery/confirm/');
    assert.deepEqual(JSON.parse(options.body), { confirm: true });
    return session;
  };
  await store.getState().recoverDevices();
  assert.equal(store.getState().user.id, 'alice', 'owner recovery adopts only the server-issued session');
  assert.equal(store.getState().isAuthenticated, true);
  mock.api = async () => { throw new ApiError('Recovery expired', 401); };
  await assert.rejects(store.getState().recoverDevices(), error => error.status === 401);
  assert.equal(store.getState().isAuthenticated, false, 'an invalid recovery proof never grants a session');
  assert.equal(mock.token, null);
} finally { delete globalThis.__sessionTest; }
console.log('PASS: restored sessions, shared startup request, offline/server retries, expired cookies and logout races');
