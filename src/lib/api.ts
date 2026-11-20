import { t, type TranslationKey } from '@/i18n';

// Vercel rewrites /api on every production domain, including custom domains.
// Keep auth cookies and Google OAuth on the same origin. A direct backend URL
// is only a development override; stale build variables must not bypass this proxy.
const environment = (import.meta as ImportMeta & { env?: ImportMetaEnv }).env;
const apiBaseUrl = environment?.DEV ? (environment.VITE_API_URL ?? '').replace(/\/$/, '') : '';
const apiUrl = (path: string) => `${apiBaseUrl}/api${path}`;

let accessToken: string | null = null;
let accountId: string | null = null;
let authGeneration = 0;
let onSessionExpired: (() => void) | null = null;
let onAccessTokenChange: ((token: string | null) => void) | null = null;
let localWorkspaceOnly = false;
export const setLocalWorkspaceOnly = (local: boolean) => { localWorkspaceOnly = local; };
const cooldowns = new Map<string, { until: number; status: number }>();
const requestFamily = (path: string) => {
  if (/^\/auth\/(login|register|password-reset\/confirm)\//.test(path)) return 'password';
  if (path.startsWith('/workspace/')) return 'workspace';
  if (path.startsWith('/catalog/')) return 'catalog';
  if (path.startsWith('/messenger/people/')) return 'directory';
  return path.split('?')[0];
};
export const setAccessTokenHandler = (handler: (token: string | null) => void) => { onAccessTokenChange = handler; };
export const setSessionExpiredHandler = (handler: () => void) => { onSessionExpired = handler; };
function expireSession(generation: number) {
  if (generation !== authGeneration) return;
  setAccessToken(null);
  onSessionExpired?.();
}
let csrfToken = '';
let csrfRequest: Promise<void> | null = null;
let refreshing: Promise<{ accessToken: string; user: unknown }> | null = null;
export const setAccessToken = (token: string | null, userId: string | null = null) => {
  if (accountId !== (token ? userId : null)) cooldowns.clear();
  accessToken = token;
  accountId = token ? userId : null;
  authGeneration++;
  onAccessTokenChange?.(token);
};

export class ApiError extends Error {
  status: number;
  details: unknown;
  retryAfter: number | null;
  constructor(message: string, status: number, details: unknown = null, retryAfter: number | null = null) { super(message); this.status = status; this.details = details; this.retryAfter = retryAfter; }
}

function responseMessage(error: unknown, status: number): string {
  if (error && typeof error === 'object' && 'code' in error && typeof error.code === 'string') {
    const accountErrors: Record<string, TranslationKey> = {
      teacher_registration_closed: 'auth.teacherPaused',
      teacher_mode_paused: 'auth.teacherModePaused',
      device_limit: 'devices.limitError', device_primary_protected: 'devices.primaryProtected',
      device_management_locked: 'devices.managementLocked', device_revoked: 'devices.revoked',
      device_missing: 'devices.missing', device_use_logout: 'devices.useLogout',
      device_recovery_expired: 'devices.recoveryExpired', device_recovery_changed: 'devices.recoveryChanged',
      username_reserved: 'auth.usernameReserved', username_inappropriate: 'auth.usernameInappropriate', username_invalid: 'auth.usernameInvalid',
      google_sign_in_required: 'auth.googleRequired', password_reset_invalid: 'auth.passwordResetInvalid', password_reset_password: 'auth.passwordResetWeak',
      email_already_registered: 'auth.emailRegistered',
    };
    if (Object.hasOwn(accountErrors, error.code)) return t(accountErrors[error.code]);
  }
  if (status === 503 && error && typeof error === 'object' && 'code' in error && typeof error.code === 'string') {
    const avatarErrors: Record<string, TranslationKey> = {
      avatar_storage_not_configured: 'profile.photoStorageSetup',
      avatar_storage_invalid_configuration: 'profile.photoStorageSetup',
      avatar_storage_invalid_credentials: 'profile.photoStorageAccess',
      avatar_storage_credentials_rejected: 'profile.photoStorageAccess',
      avatar_storage_bucket_missing: 'profile.photoStorageBucket',
      avatar_storage_bucket_private: 'profile.photoStorageBucket',
      avatar_storage_network_error: 'profile.photoStorageNetwork',
      avatar_storage_image_conversion_failed: 'profile.photoProcessing',
      avatar_storage_upload_rejected: 'profile.photoRejected',
    };
    if (Object.hasOwn(avatarErrors, error.code)) return t(avatarErrors[error.code]);
  }
  if (status === 503 && JSON.stringify(error).toLowerCase().includes('avatar storage')) return t('profile.photoUnavailable');
  if (status === 429) return t('error.throttled');
  if (status === 413 || status === 414) return t('error.large');
  if (status === 409) return t('error.conflict');
  if (status >= 500) return t('error.generic');
  const message = JSON.stringify(error).toLowerCase();
  const rules: [RegExp, TranslationKey][] = [
    [/email or password/, 'error.login'],
    [/already registered/, 'error.duplicate'],
    [/nickname.*taken/, 'error.nickname'],
    [/username is reserved/, 'auth.usernameReserved'],
    [/username contains prohibited/, 'auth.usernameInappropriate'],
    [/3 to 40 latin/, 'auth.usernameInvalid'],
    [/password.*too short/, 'error.passwordShort'],
    [/password.*too common/, 'error.passwordCommon'],
    [/password.*entirely numeric/, 'error.passwordNumeric'],
    [/password.*too similar/, 'error.passwordSimilar'],
    [/valid email/, 'error.email'],
    [/csrf/, 'error.csrf'],
    [/private or does not exist/, 'This profile is private.'],
    [/avatar.*smaller/, 'Choose an avatar smaller than 2 MB.'],
    [/international phone number/, 'profile.phoneInvalid'],
    [/oversized/, 'error.large'],
  ];
  for (const [pattern, key] of rules) if (pattern.test(message)) return t(key);
  return t(status === 401 ? 'error.expired' : status === 400 ? 'error.validation' : 'error.generic');
}

async function request(url: string, options: RequestInit, timeoutMs = 20_000): Promise<Response> {
  // onLine is a hint, not proof that this origin is unreachable. Embedded
  // browsers can report false even while their HTTP connection works.
  let timer: ReturnType<typeof setTimeout> | undefined;
  let detachAbort: (() => void) | undefined;
  let timedOut = false;
  try {
    const uploadingAvatar = options.body instanceof FormData && options.body.has('avatar');
    const duration = uploadingAvatar ? 45_000 : timeoutMs;
    let signal: AbortSignal;
    if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function' && (!options.signal || typeof AbortSignal.any === 'function')) {
      const timeout = AbortSignal.timeout(duration);
      signal = options.signal ? AbortSignal.any([options.signal, timeout]) : timeout;
    } else {
      // Keep cancellation/deadlines on browsers without the newer static APIs.
      const controller = new AbortController();
      const abort = () => controller.abort(options.signal?.reason);
      if (options.signal?.aborted) abort();
      else {
        options.signal?.addEventListener('abort', abort, { once: true });
        detachAbort = () => options.signal?.removeEventListener('abort', abort);
      }
      timer = setTimeout(() => { timedOut = true; controller.abort(); }, duration);
      signal = controller.signal;
    }
    const response = await fetch(url, { ...options, signal });
    if (timer !== undefined && response.body) {
      // The fallback deadline covers the body too. Do not clear its timer
      // after headers and leave a stalled JSON download waiting forever.
      return new Response(await response.arrayBuffer(), { status: response.status, statusText: response.statusText, headers: response.headers });
    }
    return response;
  }
  catch (error) { throw new ApiError(t(timedOut || error instanceof Error && error.name === 'TimeoutError' ? 'error.timeout' : 'error.network'), 0); }
  finally { clearTimeout(timer); detachAbort?.(); }
}

async function loadCsrf() {
  if (!csrfRequest) csrfRequest = (async () => {
    const response = await request(apiUrl('/auth/csrf/'), { credentials: 'include' });
    if (!response.ok) {
      const limited = response.status === 429 || response.status === 503;
      const seconds = Number(response.headers.get('Retry-After'));
      const retryAfter = limited ? (Number.isFinite(seconds) && seconds > 0 ? Math.min(3600, Math.ceil(seconds)) : 2) : null;
      throw new ApiError(t(response.status === 429 ? 'error.throttled' : response.status >= 500 ? 'error.serverBusy' : 'error.csrf'), response.status, null, retryAfter);
    }
    const token = (await response.json()).csrfToken;
    if (typeof token !== 'string' || !token) throw new ApiError(t('error.csrf'), 403);
    csrfToken = token;
  })().finally(() => { csrfRequest = null; });
  return csrfRequest;
}

export async function api<T>(path: string, options: RequestInit = {}, retry = true, csrfRetry = true): Promise<T> {
  // Offline identity never grants server access, even during reconnection.
  if (localWorkspaceOnly && !['/auth/csrf/', '/auth/refresh/'].includes(path)) throw new ApiError(t('error.network'), 0);
  const family = requestFamily(path);
  for (const key of ['*', family]) {
    const cooldown = cooldowns.get(key);
    if (cooldown && cooldown.until > Date.now()) throw new ApiError(t(cooldown.status === 429 ? 'error.throttled' : 'error.serverBusy'), cooldown.status, { code: 'rate_limited' }, Math.ceil((cooldown.until-Date.now())/1000));
    if (cooldown) cooldowns.delete(key);
  }
  const requestGeneration = authGeneration;
  const requestAccount = accountId;
  const method = options.method ?? 'GET';
  if (method !== 'GET' && !csrfToken) {
    await loadCsrf();
  }
  if (!path.startsWith('/auth/') && ((requestAccount && accountId !== requestAccount) || (requestGeneration !== authGeneration && requestAccount !== null))) {
    throw new ApiError(t('error.expired'), 401);
  }
  const headers = new Headers(options.headers);
  if (path.startsWith('/messenger/')) headers.set('X-Messenger-Sticker-Set', 'everyday-v2');
  if (path === '/workspace/') { headers.set('X-Workspace-Schema', 'norpad-v1'); headers.set('X-NorPad-Features', 'rich-v1'); }
  if (!(options.body instanceof FormData)) headers.set('Content-Type', 'application/json');
  if (accessToken && !path.startsWith('/auth/')) headers.set('Authorization', `Bearer ${accessToken}`);
  if (csrfToken) headers.set('X-CSRFToken', csrfToken);
  if (path === '/auth/logout/' && requestAccount) headers.set('X-Account-Id', requestAccount);
  // Generation can legitimately take longer than ordinary API reads. Leave
  // room for the server's 3s connect + 25s provider wait and saving the answer.
  const timeoutMs = method === 'POST' && /^\/(ruddy|ruby)\/study\/$/.test(path) ? 40_000 : 20_000;
  const response = await request(apiUrl(path), { ...options, headers, credentials: 'include' }, timeoutMs);
  if (!path.startsWith('/auth/') && (requestAccount !== accountId || (requestGeneration !== authGeneration && requestAccount !== null))) {
    throw new ApiError(t('error.expired'), 401);
  }
  if (response.status === 401 && retry && !path.startsWith('/auth/')) {
    if (!accountId || requestAccount !== accountId) throw new ApiError(t('error.expired'), 401);
    try { await restoreSession(); }
    catch (error) {
      if (error instanceof ApiError && error.status === 401) expireSession(requestGeneration);
      throw error;
    }
    if (requestAccount && accountId !== requestAccount) throw new ApiError(t('error.expired'), 401);
    return api<T>(path, options, false, csrfRetry);
  }
  if (response.status === 401 && !path.startsWith('/auth/')) expireSession(requestGeneration);
  if (!response.ok) {
    const body = await response.text();
    let error: { detail?: string; code?: string } = {};
    try { error = JSON.parse(body); } catch { if (/CSRF verification failed/i.test(body)) error = { code: 'csrf_failed' }; }
    const rejectedCsrf = response.status === 403 && (error?.code === 'csrf_failed' || (typeof error?.detail === 'string' && /^CSRF\b/i.test(error.detail)));
    if (rejectedCsrf) {
      csrfToken = '';
      // CSRF rejection happens before the operation. Retry it once with a fresh
      // cookie/token pair, and never replay a request for a superseded account.
      if (csrfRetry && method !== 'GET') {
        await loadCsrf();
        if (requestGeneration !== authGeneration) throw new ApiError(t('error.expired'), 401);
        return api<T>(path, options, retry, false);
      }
      error = { detail: 'CSRF verification failed.' };
    }
    let retryAfter: number | null = null;
    if (response.status === 429 || (response.status === 503 && error?.code === 'server_busy')) {
      const header = Number(response.headers.get('Retry-After'));
      retryAfter = Number.isFinite(header) && header > 0 ? Math.min(3600, Math.ceil(header)) : 2;
      if (requestGeneration === authGeneration && requestAccount === accountId) {
        if (cooldowns.size >= 64) cooldowns.delete(cooldowns.keys().next().value!);
        cooldowns.set(error?.code === 'rate_limited' ? '*' : family, { until: Date.now()+retryAfter*1000, status: response.status });
      }
    }
    throw new ApiError(error?.code === 'server_busy' ? t('error.serverBusy') : responseMessage(error, response.status), response.status, error, retryAfter);
  }
  if (!path.startsWith('/auth/') && requestAccount !== accountId) {
    throw new ApiError(t('error.expired'), 401);
  }
  return response.status === 204 ? undefined as T : response.json();
}

export async function restoreSession() {
  if (!refreshing) {
    const generation = authGeneration;
    const expectedAccount = accountId;
    const refresh = () => {
      if (generation !== authGeneration) throw new ApiError(t('error.expired'), 401);
      return api<{ accessToken: string; user: { id: string } }>('/auth/refresh/', { method: 'POST' }, false);
    };
    // Tabs share the refresh cookie. Serializing rotation prevents one tab from
    // submitting the cookie just invalidated by another tab's refresh.
    const pending = Promise.resolve().then(async () => {
      let started = false;
      try {
        if (typeof navigator === 'undefined' || !navigator.locks?.request) return refresh();
        return await navigator.locks.request('anordesk-session-refresh', () => { started = true; return refresh(); });
      } catch (error) {
        // A browser policy can disable Web Locks. Fall back only before the
        // operation starts; never replay a refresh that has already rotated.
        if (!started && error instanceof Error && ['SecurityError', 'NotSupportedError'].includes(error.name)) return refresh();
        throw error;
      }
    });
    refreshing = pending
      .then(session => {
        // Another tab may have replaced the shared refresh cookie with another
        // account. Never replay this account's workspace PUT using that token.
        if (generation !== authGeneration || (expectedAccount && expectedAccount !== session.user.id)) throw new ApiError(t('error.expired'), 401);
        setAccessToken(session.accessToken, session.user.id);
        return session;
      })
      .catch(error => {
        if (error instanceof ApiError && error.status === 401) expireSession(generation);
        throw error;
      })
      .finally(() => { refreshing = null; });
  }
  return refreshing;
}
