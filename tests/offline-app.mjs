import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

const url = value => `data:text/javascript;base64,${Buffer.from(value).toString('base64')}`;
const compile = file => ts.transpileModule(readFileSync(new URL(file, import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const storage = new Map();
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
  getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key),
} });
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { onLine: true } });
const identity = await import(url(compile('../src/lib/offlineIdentity.ts')));
const alice = { id: 'alice', name: 'Alice', email: 'private@example.invalid', role: 'STUDENT', profile: {
  role: 'STUDENT', nickname: 'alice', name: 'Alice', onboardingComplete: true, focusSeconds: 20,
  socials: { telegram: 'private' }, bio: 'private bio', avatar: 'private image',
} };
identity.rememberOfflineIdentity(alice);
assert.equal(identity.readOfflineIdentity().id, 'alice');
assert.ok(![...storage.values()].join('').includes('private'), 'offline identity excludes email, socials, biography and images');
const identityKey = [...storage.keys()][0];
const saved = storage.get(identityKey);
storage.set(identityKey, JSON.stringify({ ...JSON.parse(saved), verifiedAt: Date.now()-8*86400_000 }));
assert.equal(identity.readOfflineIdentity(), null, 'offline local access expires after seven days without online verification');
identity.rememberOfflineIdentity({ ...alice, role: 'TEACHER' });
assert.equal(identity.readOfflineIdentity(), null, 'paused teacher accounts never gain offline access');
identity.rememberOfflineIdentity(alice);
identity.forgetOfflineIdentity();
assert.equal(identity.readOfflineIdentity(), null);

// Real auth state transitions: no fabricated token/authentication, fresh online
// identity required before sync resumes, 401 revokes local reopening as well.
let restoreCalls = 0, token = null, localOnly = false, result = { user: alice, accessToken: 'synthetic-token' };
globalThis.__offlineAuth = { restore: async () => { restoreCalls++; if (result instanceof Error) throw result; return result; },
  token: value => { token = value; }, local: value => { localOnly = value; } };
const api = url(`export class ApiError extends Error { constructor(message,status,details){super(message);this.status=status;this.details=details;} }
export const restoreSession=()=>globalThis.__offlineAuth.restore(); export const api=async()=>{};
export const setAccessToken=(value)=>globalThis.__offlineAuth.token(value);
export const setAccessTokenHandler=()=>{}; export const setSessionExpiredHandler=()=>{};
export const setLocalWorkspaceOnly=value=>globalThis.__offlineAuth.local(value);`);
const { ApiError } = await import(api);
let source = compile('../src/store/useAuthStore.ts');
for (const [key, replacement] of Object.entries({ zustand: import.meta.resolve('zustand'), '@/lib/api': api,
  '@/i18n': new URL('../src/i18n/index.ts', import.meta.url).href,
  '@/lib/offlineIdentity': url(compile('../src/lib/offlineIdentity.ts')) })) source = source.replaceAll(`'${key}'`, JSON.stringify(replacement));
const { useAuthStore: auth } = await import(url(source));
await auth.getState().initialize();
assert.equal(auth.getState().isAuthenticated, true);
navigator.onLine = false;
result = new ApiError('network unavailable', 0);
await auth.getState().initialize();
assert.equal(restoreCalls, 2, 'offline hints still permit one real session probe');
assert.equal(auth.getState().offlineSession, true);
assert.equal(auth.getState().isAuthenticated, false, 'local identity is never server authentication');
assert.equal(auth.getState().accessToken, null);
assert.equal(token, null);
assert.equal(localOnly, true);
result = { user: alice, accessToken: 'synthetic-token' };
await auth.getState().initialize();
assert.equal(auth.getState().offlineSession, false);
assert.equal(auth.getState().isAuthenticated, true);
assert.equal(localOnly, false);
assert.equal(navigator.onLine, false, 'successful server verification overrides a false offline hint');
// A cached workspace opens synchronously; verifying it must not hold the UI.
auth.setState({ user: null, isAuthenticated: false, accessToken: null, offlineSession: false });
let finishProbe;
result = new Promise(resolve => { finishProbe = resolve; });
const pendingProbe = auth.getState().initialize();
assert.equal(auth.getState().offlineSession, true);
assert.equal(auth.getState().isInitializing, false);
assert.equal(auth.getState().accessToken, null, 'cached identity never grants a server credential');
finishProbe({ user: alice, accessToken: 'synthetic-token' });
await pendingProbe;
assert.equal(auth.getState().isAuthenticated, true);
navigator.onLine = true;
// Some networks report online even when the server is unreachable. A verified
// cached identity still allows local tools after the first failed request.
result = new ApiError('network unavailable', 0);
const beforeNetworkFallback = restoreCalls;
await auth.getState().initialize();
assert.equal(auth.getState().offlineSession, true);
assert.equal(auth.getState().isAuthenticated, false);
assert.equal(auth.getState().accessToken, null);
assert.equal(localOnly, true);
assert.equal(restoreCalls, beforeNetworkFallback + 1, 'verified device data opens without three serial network timeouts');
result = { user: alice, accessToken: 'synthetic-token' };
await auth.getState().initialize();
assert.equal(auth.getState().offlineSession, false);
navigator.onLine = false; await auth.getState().initialize();
navigator.onLine = true; result = new ApiError('revoked', 401);
await auth.getState().initialize();
assert.equal(auth.getState().offlineSession, false);
assert.equal(auth.getState().user, null);
assert.equal(identity.readOfflineIdentity(), null, 'server revocation removes the offline identity');

// Execute the generated worker, with an actual CacheStorage-shaped fixture.
// Check lifecycle caching, navigation fallback, denied private resources, and
// failed upgrades retaining the prior working release.
const worker = readFileSync(new URL('../dist/app-sw.js', import.meta.url), 'utf8');
assert.ok(!worker.includes('__ANORDESK_OFFLINE_VERSION__'));
const listeners = {}, stores = new Map();
let failNetwork = false, failInstall = false, claimed = false;
const cacheApi = {
  keys: async () => [...stores.keys()], delete: async name => stores.delete(name),
  open: async name => {
    if (!stores.has(name)) stores.set(name, new Map());
    const entries = stores.get(name);
    return { match: async path => entries.get(path)?.clone(), addAll: async requests => {
      if (failInstall) throw new Error('partial release');
      for (const request of requests) {
        assert.equal(request.credentials, 'omit');
        assert.ok(!request.url.includes('/api/'));
        const path = new URL(request.url).pathname;
        entries.set(path, new Response(path === '/app-shell.html' ? '<div id="root"></div>' : 'static module'));
      }
    } };
  },
};
class LocalRequest extends Request { constructor(path, options) { super(new URL(path, 'https://anordesk.uz'), options); } }
const context = { self: { location: { origin: 'https://anordesk.uz' }, addEventListener: (name, callback) => listeners[name] = callback,
  skipWaiting: async () => {}, clients: { claim: async () => { claimed = true; } } },
  URL, Response, Request: LocalRequest, caches: cacheApi, fetch: async () => { if (failNetwork) throw new Error('offline'); return new Response('online'); } };
vm.runInNewContext(worker, context);
const lifecycle = async name => { let pending; listeners[name]({ waitUntil: promise => { pending = promise; } }); await pending; };
await lifecycle('install'); await lifecycle('activate'); assert.equal(claimed, true);
const fetchWorker = (path, mode = 'navigate', method = 'GET') => {
  let pending;
  listeners.fetch({ request: { url: new URL(path, 'https://anordesk.uz').href, mode, method }, respondWith: response => { pending = response; } });
  return pending;
};
failNetwork = true;
for (const path of ['/app', '/app/norpad', '/app/timer']) assert.ok((await (await fetchWorker(path)).text()).includes('id="root"'));
assert.equal((await fetchWorker('/')).status, 503, 'public web root never turns into a private offline app');
assert.equal((await fetchWorker('/auth/reset')).status, 503, 'password recovery is not cached');
for (const path of ['/api/me/', '/api/workspace/', '/media/photo.png', '/chat', 'https://other.example/app']) assert.equal(fetchWorker(path), undefined);
assert.equal(fetchWorker('/api/auth/refresh/', 'cors', 'POST'), undefined);
assert.equal(fetchWorker('/assets/not-listed.js', 'cors'), undefined);
const cachedPaths = [...stores.values()][0];
const script = [...cachedPaths.keys()].find(path => path.endsWith('.js'));
assert.equal(await (await fetchWorker(script, 'cors')).text(), 'static module');
assert.ok([...cachedPaths.keys()].every(path => path === '/app-shell.html' || path.startsWith('/assets/')));
const previous = [...stores.keys()][0];
failInstall = true;
vm.runInNewContext(worker.replace(/const VERSION = '[^']+';/, "const VERSION = 'failed-release';"), { ...context });
await assert.rejects(lifecycle('install'));
assert.equal(stores.has(previous), true, 'a failed upgrade retains the earlier complete cache');
assert.equal(stores.has('anordesk-shell-failed-release'), false);

delete globalThis.__offlineAuth;
console.log('PASS: offline identity expires, no tokens or server permissions, reconnect verification/revocation, production shell precache, private-data exclusions and safe failed upgrades');
