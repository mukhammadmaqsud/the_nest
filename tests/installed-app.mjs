import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

const code = ts.transpileModule(readFileSync(new URL('../src/lib/appRuntime.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
let test = 0;
const fresh = () => import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}#${test++}`);
function browser({ path = '/', search = '', standalone = false, ios = false, storage = new Map() } = {}) {
  const listeners = new Map();
  const media = { matches: standalone, addEventListener: (name, cb) => listeners.set('media:'+name, cb), removeEventListener: name => listeners.delete('media:'+name) };
  globalThis.window = { navigator: { standalone: ios }, location: { pathname: path, search }, matchMedia: () => media,
    sessionStorage: { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key) },
    addEventListener: (name, cb) => listeners.set(name, cb), removeEventListener: name => listeners.delete(name) };
  return { media, storage, listeners };
}
try {
  for (const options of [{ standalone: true }, { ios: true }, { path: '/app', search: '?launch=installed' }, { path: '/auth', search: '?google=success&app=1' }, { path: '/auth', search: '?google_error=cancelled&app=1' }]) {
    const { media, storage } = browser(options);
    const runtime = await fresh();
    runtime.captureAppRuntime();
    assert.equal(runtime.isInstalledApp(), true);
    window.navigator.standalone = false; media.matches = false; window.location = { pathname: '/auth', search: '' };
    assert.equal(runtime.isInstalledApp(), true, 'app mode survives sign-out, history navigation and OAuth display-mode changes');
    window.location = { pathname: '/', search: '' };
    assert.equal(runtime.isInstalledApp(), true, 'same-window SPA Back to root must stay inside the app');
    window.location = { pathname: '/auth', search: '' };
    const reloaded = await fresh();
    assert.equal(reloaded.isInstalledApp(), true, 'app mode survives a reload in the same window');
    assert.equal(storage.get('anordesk:installed-window'), '1');
    window.location = { pathname: '/', search: '' }; reloaded.captureAppRuntime();
    const browserReload = await fresh(); browserReload.captureAppRuntime();
    assert.equal(browserReload.isInstalledApp(), false, 'a fresh public browser visit exits stale app mode');
    assert.equal(storage.has('anordesk:installed-window'), false, 'old app markers must not trap a browser visit');
  }
  for (const options of [{}, { path: '/auth', search: '?google=success' }, { path: '/', search: '?app=1&next=https://evil.example' }]) {
    browser(options); const runtime = await fresh(); runtime.captureAppRuntime();
    assert.equal(runtime.isInstalledApp(), false, 'ordinary browser visits still get the public website');
  }
  {
    const { storage } = browser({ storage: new Map([['anordesk:installed-window', '1']]) });
    const runtime = await fresh();
    assert.equal(runtime.isInstalledApp(), false, 'a stale stored flag cannot classify the public browser root as an app');
    runtime.captureAppRuntime(); assert.equal(storage.size, 0);
  }
  browser(); window.matchMedia = text => ({matches:text.includes('(display-mode: fullscreen)')});
  const fullscreenBrowser = await fresh(); fullscreenBrowser.captureAppRuntime();
  assert.equal(fullscreenBrowser.isInstalledApp(), false, 'browser fullscreen is not proof of app installation');
  const { media, listeners } = browser(); const runtime = await fresh(); let updates = 0;
  const stop = runtime.watchAppRuntime(() => updates++);
  media.matches = true; listeners.get('media:change')();
  assert.equal(runtime.isInstalledApp(), true); assert.equal(updates, 1);
  stop(); assert.equal(listeners.size, 0);
  browser({ standalone: true, path: '/auth' }); window.sessionStorage = { getItem() { throw Error('disabled'); }, setItem() { throw Error('disabled'); } };
  const restricted = await fresh(); restricted.captureAppRuntime(); window.matchMedia = () => ({ matches: false });
  assert.equal(restricted.isInstalledApp(), true, 'storage restrictions must not break installed navigation');
} finally { delete globalThis.window; }
assert.equal((await fresh()).isInstalledApp(), false, 'safe without a browser');

const manifest = JSON.parse(readFileSync(new URL('../public/manifest.webmanifest', import.meta.url), 'utf8'));
assert.equal(manifest.id, '/'); assert.equal(manifest.start_url, '/app?launch=installed'); assert.equal(manifest.display, 'standalone');
const config = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
const fallback = new RegExp('^' + config.rewrites.at(-1).source.replace(':path', '') + '$');
assert.equal(fallback.test('/landing/norpad-mobile.webp'), false, 'the real mobile screenshot must be served outside the SPA rewrite');
assert.equal(fallback.test('/app-sw.js'), false, 'Vercel must serve JavaScript for worker registration');
const listeners = {}; let networkError = true; let lastCache;
vm.runInNewContext(readFileSync(new URL('../public/app-sw.js', import.meta.url), 'utf8'), { self: { location: { origin: 'https://anordesk.uz' }, addEventListener: (name, cb) => listeners[name] = cb, skipWaiting() {}, clients: { claim() {} } }, URL, Response,
  fetch: async (_request, options) => { lastCache = options.cache; if (networkError) throw Error('offline'); return new Response('network'); } });
for (const [url, mode] of [['/api/me/', 'navigate'], ['/api/auth/refresh/', 'cors'], ['/media/avatar.png', 'navigate'], ['/chat', 'navigate'], ['/chat/u/someone', 'navigate'], ['/assets/private.js', 'cors'], ['https://other.example/', 'navigate']]) {
  let intercepted = false; listeners.fetch({ request: { url: new URL(url, 'https://anordesk.uz').href, mode }, respondWith() { intercepted = true; } });
  assert.equal(intercepted, false, `${url}: never intercept private data or Messenger's scope`);
}
const request = async path => { let response; listeners.fetch({ request: { url: 'https://anordesk.uz' + path, mode: 'navigate' }, respondWith(value) { response = value; } }); return response; };
const offline = await request('/'); assert.equal(offline.status, 503); assert.equal(offline.headers.get('cache-control'), 'no-store');
const html = await offline.text(); assert.ok(html.includes('href="/app"')); assert.ok(!html.includes('landing-main'));
networkError = false; assert.equal(await (await request('/app')).text(), 'network'); assert.equal(lastCache, 'no-store');
console.log('PASS: Android/iOS app detection, per-window OAuth continuity, storage fallback, install manifest, Vercel worker route and private-data-safe network-only navigation');

// The browser may offer installation while the first session request is pending.
// Capture that event before any landing subscriber has mounted.
{
  const { listeners } = browser();
  const source = ts.transpileModule(readFileSync(new URL('../src/lib/appInstall.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
  const { appInstall, listenForAppInstall } = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);
  try {
    listenForAppInstall(); listenForAppInstall(); assert.equal(listeners.size, 2);
    let calls = 0;
    const offered = new Event('beforeinstallprompt', { cancelable: true });
    offered.prompt = async () => { calls++; };
    offered.userChoice = Promise.resolve({ outcome: 'dismissed' });
    listeners.get('beforeinstallprompt')(offered);
    assert.equal(offered.defaultPrevented, true);
    assert.equal(appInstall.getSnapshot().canInstall, true, 'a later subscriber sees the early browser offer');
    let updates = 0; const unsubscribe = appInstall.subscribe(() => updates++);
    await Promise.all([appInstall.install(), appInstall.install()]);
    assert.equal(calls, 1, 'a one-shot prompt cannot be opened twice');
    assert.equal(appInstall.getSnapshot().installed, false, 'cancelling never claims installation succeeded');
    assert.equal(appInstall.getSnapshot().installing, false);
    assert.equal(appInstall.getSnapshot().canInstall, false);
    const failed = new Event('beforeinstallprompt', { cancelable: true }); failed.prompt = async () => { throw Error('browser rejected'); }; failed.userChoice = Promise.resolve({ outcome: 'dismissed' });
    listeners.get('beforeinstallprompt')(failed); await appInstall.install();
    assert.equal(appInstall.getSnapshot().installing, false, 'a rejected browser prompt leaves controls usable');
    listeners.get('appinstalled')(); assert.equal(appInstall.getSnapshot().installed, true);
    assert.ok(updates > 0); unsubscribe();
  } finally { delete globalThis.window; }
}
console.log('PASS: early installation offer survives route loading, duplicate clicks, dismissal and rejected browser prompts');
