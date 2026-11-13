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
  for (const options of [{ standalone: true }, { ios: true }, { path: '/app', search: '?launch=installed' }, { path: '/app/', search: '?launch=installed' }, { path: '/auth/', search: '?google=success&app=1' }, { path: '/auth', search: '?google=success&app=1' }, { path: '/auth', search: '?google_error=cancelled&app=1' }]) {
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

// The browser can offer installation before the heavy SPA module has executed.
// Exercise the actual head bootstrap and its handoff instead of assuming the
// first event always happens after React/session startup.
{
  const source = ts.transpileModule(readFileSync(new URL('../src/lib/appInstall.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
  const bootstrap = readFileSync(new URL('../index.html', import.meta.url), 'utf8').match(/<script id="app-install-bootstrap">(.*?)<\/script>/s)[1];
  let sequence = 0;
  const load = () => import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}#bootstrap-${sequence++}`);
  const fakeWindow = () => Object.assign(new EventTarget(), { navigator: { userActivation: { isActive: true } }, location: { pathname: '/', origin: 'https://anordesk.uz' } });
  const offer = (target, callback = async () => {}, outcome = 'dismissed') => {
    const event = new Event('beforeinstallprompt', { cancelable: true });event.prompt = callback;event.userChoice = Promise.resolve({ outcome });target.dispatchEvent(event);return event;
  };
  try {
    globalThis.window = fakeWindow();let registrations = 0, calls = 0;
    window.navigator.serviceWorker = { register: async () => { registrations++;return { scope:'https://anordesk.uz/' }; } };
    vm.runInNewContext(bootstrap, { window, navigator: window.navigator, location: window.location });
    assert.equal(registrations, 1, 'worker startup does not wait for the SPA');
    const event = offer(window, async () => { calls++; }, 'accepted');assert.ok(event.defaultPrevented);assert.equal(calls, 0, 'capturing an offer never opens a prompt without a click');
    const early = await load();assert.equal(early.appInstall.getServerSnapshot().ready, false);early.listenForAppInstall();assert.equal(early.appInstall.getSnapshot().ready, true);assert.ok(early.appInstall.getSnapshot().canInstall);assert.equal(window.__anordeskInstallBootstrap.prompt, null, 'the head hands off and releases its event');
    assert.equal(await early.appInstall.install(), 'accepted');assert.equal(calls, 1);assert.equal(early.appInstall.getSnapshot().installed, false, 'acceptance is not fabricated installation completion');
    window.dispatchEvent(new Event('appinstalled'));assert.equal(early.appInstall.getSnapshot().installed, true);

    globalThis.window = fakeWindow();window.onbeforeinstallprompt = null;const delayed = await load();delayed.listenForAppInstall();calls = 0;
    const pending = delayed.appInstall.install();assert.equal(delayed.appInstall.getSnapshot().installing, true);
    offer(window, async () => { calls++; });assert.equal(await pending, 'dismissed');assert.equal(calls, 1, 'one click can consume an offer that arrives just after it');assert.equal(delayed.appInstall.getSnapshot().installing, false);

    globalThis.window = fakeWindow();const activation = await load();activation.listenForAppInstall();calls = 0;offer(window, async () => { calls++; });window.navigator.userActivation.isActive = false;
    assert.equal(await activation.appInstall.install(), 'retry');assert.equal(calls, 0);assert.equal(activation.appInstall.getSnapshot().canInstall, true, 'expired activation does not consume the browser offer');window.navigator.userActivation.isActive = true;assert.equal(await activation.appInstall.install(), 'dismissed');assert.equal(calls, 1);

    globalThis.window = fakeWindow();const unsupported = await load();unsupported.listenForAppInstall();assert.equal(await unsupported.appInstall.install(), 'unsupported');assert.equal(unsupported.appInstall.getSnapshot().installing, false);

    globalThis.window = fakeWindow();let resolveRelated;window.navigator.getInstalledRelatedApps = () => new Promise(resolve => { resolveRelated = resolve; });const freshOffer = await load();freshOffer.listenForAppInstall();calls = 0;offer(window,async () => { calls++; });resolveRelated([{ platform:'webapp',id:'https://anordesk.uz/' }]);await Promise.resolve();assert.equal(freshOffer.appInstall.getSnapshot().installed,false,'cached installed-app metadata cannot override a real browser installation offer');assert.equal(await freshOffer.appInstall.install(),'dismissed');assert.equal(calls,1);

    globalThis.window = fakeWindow();window.onbeforeinstallprompt = null;const unavailable = await load();unavailable.listenForAppInstall();
    const set = globalThis.setTimeout, clear = globalThis.clearTimeout;let expire;
    try {
      globalThis.setTimeout = callback => { expire = callback;return 123; };globalThis.clearTimeout = () => {};
      const pending = unavailable.appInstall.install();expire();assert.equal(await pending, 'unavailable');assert.equal(unavailable.appInstall.getSnapshot().installing, false, 'waiting for a browser offer is bounded');
    } finally { globalThis.setTimeout = set;globalThis.clearTimeout = clear; }

    for(const [app,expected] of [[{ id:'https://anordesk.uz/chat' },false],[{ id:'https://anordesk.uz/' },true],[{ url:'https://anordesk.uz/manifest.webmanifest' },true],[{ url:'https://anordesk.uz/messenger.webmanifest' },false]]) {
      globalThis.window = fakeWindow();window.navigator.getInstalledRelatedApps = async () => [{ platform:'webapp', ...app }];const related = await load();related.listenForAppInstall();await Promise.resolve();assert.equal(related.appInstall.getSnapshot().installed, expected, 'match the main app ID or its manifest when older browser results omit ID');
      if(expected) { calls = 0;offer(window,async () => { calls++; });assert.equal(related.appInstall.getSnapshot().installed,false,'a later native offer enables installation even after installed detection');assert.equal(await related.appInstall.install(),'dismissed');assert.equal(calls,1); }
    }
  } finally { delete globalThis.window; }
}
console.log('PASS: head-captured prompt/worker handoff, delayed one-click offer, transient activation, bounded waiting, unsupported browsers and exact installed-app identity');
