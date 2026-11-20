import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const source = readFileSync(new URL('../src/lib/api.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText
  .replaceAll("'@/i18n'", JSON.stringify(new URL('../src/i18n/index.ts', import.meta.url).href));
const { api, ApiError, setAccessToken, restoreSession, setSessionExpiredHandler, setAccessTokenHandler, setLocalWorkspaceOnly } = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`);
const originalFetch = globalThis.fetch;
const originalTimeout = AbortSignal.timeout;
const originalWindow = globalThis.window;
// Exercise actual API calls with a stale production build variable on all hosts.
for (const [hostname, dev, expected] of [
  ['anordesk.uz', false, '/api/auth/google/config/'],
  ['www.anordesk.uz', false, '/api/auth/google/config/'],
  ['the-nest-flax.vercel.app', false, '/api/auth/google/config/'],
  ['localhost', true, 'https://old.example/api/auth/google/config/'],
]) {
  globalThis.window = { location: { hostname } };
  const variant = compiled.replace('import.meta.env', JSON.stringify({ DEV: dev, VITE_API_URL: 'https://old.example/' }));
  const module = await import(`data:text/javascript;base64,${Buffer.from(variant + `\n// ${hostname}`).toString('base64')}`);
  globalThis.fetch = async (url, options) => {
    assert.equal(url, expected);
    assert.equal(options.credentials, 'include');
    return new Response(JSON.stringify({ enabled: true, googleOnly: true }));
  };
  assert.equal((await module.api('/auth/google/config/')).enabled, true);
}
globalThis.fetch = originalFetch;
if (originalWindow === undefined) delete globalThis.window;
else globalThis.window = originalWindow;

try {
  const budgets = [];
  AbortSignal.timeout = milliseconds => { budgets.push(milliseconds); return originalTimeout(milliseconds); };
  globalThis.fetch = async url => new Response(JSON.stringify(url.endsWith('/csrf/') ? { csrfToken: 'synthetic-csrf' } : { ok: true }));
  for (const path of ['/ruddy/study/', '/ruby/study/', '/workspace/', '/ruddy/config/', '/messenger/action/']) {
    budgets.length = 0;
    await api(path, { method: 'POST', body: '{}' });
    assert.equal(budgets.at(-1), path.endsWith('/study/') ? 40_000 : 20_000, 'only AI generation gets the longer deadline');
  }
  AbortSignal.timeout = originalTimeout;
  let offlineCalls = 0;
  globalThis.fetch = async () => { offlineCalls++; throw new Error('must not reach server'); };
  setLocalWorkspaceOnly(true);
  for (const path of ['/workspace/', '/ruddy/config/', '/me/', '/auth/logout/', '/auth/login/']) {
    await assert.rejects(api(path), error => error instanceof ApiError && error.status === 0);
  }
  assert.equal(offlineCalls, 0, 'offline identity cannot call protected or sign-in APIs, even with a live network');
  setLocalWorkspaceOnly(false);
  for (const [status, payload, expected] of [
    [401, { detail: 'Email or password is incorrect.' }, 'Elektron pochta yoki parol noto‘g‘ri.'],
    [400, { password: ['This password is too short. It must contain at least 8 characters.'] }, 'Parol kamida 8 ta belgidan iborat bo‘lishi kerak.'],
    [400, { nickname: ['Nickname is already taken.'] }, 'Bu foydalanuvchi nomi band.'],
    [400, { code: 'username_reserved' }, 'Bu nom platforma yoki rasmiy xizmat uchun band. Boshqa username tanlang.'],
    [400, { code: 'email_already_registered' }, 'Bu email bilan hisob mavjud. Yangi hisob ochish o‘rniga kiring; Google’ga bog‘langan bo‘lsa, «Google orqali davom etish»ni tanlang.'],
    [400, { nickname: ['Username contains prohibited language.'] }, 'Bu username’da nomaqbul so‘z bor. Boshqa nom tanlang.'],
    [403, { code: 'google_sign_in_required' }, 'Bu hisob Google’ga bog‘langan. «Google orqali davom etish»ni tanlang.'],
    [400, { code: 'password_reset_invalid' }, 'Tiklash havolasi noto‘g‘ri, eskirgan yoki ishlatilgan. Hisobni tiklash uchun yangi havola oling.'],
    [500, { detail: 'Internal implementation details' }, 'Amalni bajarib bo‘lmadi. Qayta urinib ko‘ring.'],
    [503, { detail: 'Avatar storage is unavailable. Please try again later.' }, 'Rasmni saqlash xizmati hozircha ishlamayapti. Keyinroq qayta urinib ko‘ring.'],
    [503, { detail: 'Avatar storage is unavailable.', code: 'avatar_storage_not_configured' }, 'Rasm saqlash xizmati hali to‘g‘ri sozlanmagan. Administratorga xabar bering.'],
    [503, { code: 'avatar_storage_invalid_configuration' }, 'Rasm saqlash xizmati hali to‘g‘ri sozlanmagan. Administratorga xabar bering.'],
    [503, { code: 'avatar_storage_invalid_credentials' }, 'Rasm saqlash xizmatiga kirish rad etildi. Administrator ulanish kalitini tekshirishi kerak.'],
    [503, { code: 'avatar_storage_credentials_rejected' }, 'Rasm saqlash xizmatiga kirish rad etildi. Administrator ulanish kalitini tekshirishi kerak.'],
    [503, { code: 'avatar_storage_bucket_missing' }, 'Profil rasmlarini saqlash joyi mavjud emas yoki yopiq. Administrator sozlamalarni tekshirishi kerak.'],
    [503, { code: 'avatar_storage_bucket_private' }, 'Profil rasmlarini saqlash joyi mavjud emas yoki yopiq. Administrator sozlamalarni tekshirishi kerak.'],
    [503, { code: 'avatar_storage_network_error' }, 'Rasm saqlash xizmatiga ulanib bo‘lmadi. Birozdan so‘ng qayta urinib ko‘ring.'],
    [503, { code: 'avatar_storage_image_conversion_failed' }, 'Rasmni qayta ishlashda xato yuz berdi. Boshqa JPG, PNG yoki WebP rasm tanlang.'],
    [503, { code: 'avatar_storage_upload_rejected' }, 'Saqlash xizmati rasmni qabul qilmadi. Boshqa rasm bilan urinib ko‘ring; xato takrorlansa administratorga xabar bering.'],
    [503, { detail: 'Avatar storage is unavailable.', code: 'avatar_storage_future_reason' }, 'Rasmni saqlash xizmati hozircha ishlamayapti. Keyinroq qayta urinib ko‘ring.'],
    [403, { code: 'device_primary_protected' }, 'Asosiy qurilmani boshqasi chiqara olmaydi.'],
    [403, { code: 'device_management_locked' }, 'Bu qurilmada boshqa qurilmalarni boshqarish huquqi yo‘q. Ro‘yxatni yangilang.'],
    [503, { detail: 'Internal implementation details', code: 'constructor' }, 'Amalni bajarib bo‘lmadi. Qayta urinib ko‘ring.'],
  ]) {
    globalThis.fetch = async () => new Response(JSON.stringify(payload), { status });
    await assert.rejects(api('/auth/login/'), error => error instanceof ApiError && error.status === status && error.message === expected);
  }
  globalThis.fetch = async () => { throw new TypeError('Failed to fetch'); };
  await assert.rejects(api('/auth/login/'), error => error instanceof ApiError && error.status === 0 && error.message.startsWith('Serverga ulanib bo‘lmadi.'));
  globalThis.fetch = async () => new Response(JSON.stringify({ ok: true }));
  assert.deepEqual(await api('/auth/login/'), { ok: true }, 'successful responses remain unchanged');
  const json = (data, status = 200) => new Response(JSON.stringify(data), { status });
  let currentStoreToken;
  setAccessTokenHandler(token => { currentStoreToken = token; });
  setAccessToken('expired-alice-token', 'alice');
  let attempts = 0;
  globalThis.fetch = async (url, options) => {
    if (url.endsWith('/csrf/')) return json({ csrfToken: 'test-csrf' });
    if (url.endsWith('/refresh/')) return json({ accessToken: 'fresh-alice-token', user: { id: 'alice' } });
    if (++attempts === 1) return json({}, 401);
    assert.equal(options.headers.get('Authorization'), 'Bearer fresh-alice-token');
    return json({ saved: true });
  };
  assert.deepEqual(await api('/workspace/', { method: 'PUT', body: '{}' }), { saved: true });
  assert.equal(attempts, 2, 'expired token retries using the same account');
  assert.equal(currentStoreToken, 'fresh-alice-token', 'auth store also receives the refreshed token');
  setAccessToken('expired-alice-token', 'alice');
  attempts = 0;
  let expired = 0;
  setSessionExpiredHandler(() => { expired++; });
  globalThis.fetch = async url => {
    if (url.endsWith('/refresh/')) return json({ accessToken: 'bob-token', user: { id: 'bob' } });
    attempts++;
    return json({}, 401);
  };
  await assert.rejects(api('/workspace/', { method: 'PUT', body: '{}' }), error => error instanceof ApiError && error.status === 401);
  assert.equal(attempts, 1, 'never replay Alice data with Bob credentials');
  assert.equal(expired, 1, 'invalid session returns UI to sign-in instead of trapping logout');
  await assert.rejects(api('/workspace/', { method: 'PUT', body: '{}' }), error => error.status === 401);
  assert.equal(attempts, 2, 'subsequent attempts still cannot cross accounts');
  let finishRefresh;
  setAccessToken('old-token', 'alice');
  globalThis.fetch = () => new Promise(resolve => { finishRefresh = resolve; });
  const lateRefresh = restoreSession();
  while (!finishRefresh) await new Promise(resolve => setImmediate(resolve));
  setAccessToken(null);
  finishRefresh(json({ accessToken: 'late-token', user: { id: 'alice' } }));
  await assert.rejects(lateRefresh, error => error.status === 401, 'late refresh cannot resurrect logout');
  setAccessToken('revoked-socket-token', 'alice');
  const beforeRevocation = expired;
  globalThis.fetch = async () => json({}, 401);
  await assert.rejects(restoreSession(), error => error.status === 401);
  assert.equal(expired, beforeRevocation + 1, 'a WebSocket-initiated rejected refresh immediately ends the UI session');
  assert.equal(currentStoreToken, null);

  // In-flight request completing after account switch or logout must be rejected and never leaked
  let finishInFlight;
  setAccessToken('alice-token', 'alice');
  globalThis.fetch = () => new Promise(resolve => { finishInFlight = resolve; });
  const pendingInFlight = api('/workspace/');
  setAccessToken('bob-token', 'bob');
  finishInFlight(json({ secret: 'alice-workspace' }, 200));
  await assert.rejects(pendingInFlight, error => error instanceof ApiError && error.status === 401, 'in-flight response after account switch is rejected');
} finally { globalThis.fetch = originalFetch; AbortSignal.timeout = originalTimeout; }
console.log('PASS: localized errors, same-account token refresh, cross-account replay rejection and logout race');
