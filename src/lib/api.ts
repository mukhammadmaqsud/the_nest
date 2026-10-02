import { t, type TranslationKey } from '@/i18n';

let accessToken: string | null = null;
let csrfToken = '';
let refreshing: Promise<{ accessToken: string; user: unknown }> | null = null;
export const setAccessToken = (token: string | null) => { accessToken = token; };

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) { super(message); this.status = status; }
}

function responseMessage(error: unknown, status: number): string {
  if (status === 429) return t('error.throttled');
  if (status === 409) return t('error.conflict');
  if (status >= 500) return t('error.generic');
  const message = JSON.stringify(error).toLowerCase();
  const rules: [RegExp, TranslationKey][] = [
    [/email or password/, 'error.login'],
    [/already registered/, 'error.duplicate'],
    [/nickname.*taken/, 'error.nickname'],
    [/password.*too short/, 'error.passwordShort'],
    [/password.*too common/, 'error.passwordCommon'],
    [/password.*entirely numeric/, 'error.passwordNumeric'],
    [/password.*too similar/, 'error.passwordSimilar'],
    [/valid email/, 'error.email'],
    [/csrf/, 'error.csrf'],
    [/private or does not exist/, 'This profile is private.'],
    [/avatar.*smaller/, 'Choose an avatar smaller than 2 MB.'],
    [/oversized/, 'error.large'],
  ];
  for (const [pattern, key] of rules) if (pattern.test(message)) return t(key);
  return t(status === 401 ? 'error.expired' : status === 400 ? 'error.validation' : 'error.generic');
}

async function request(url: string, options: RequestInit): Promise<Response> {
  try { return await fetch(url, options); }
  catch { throw new ApiError(t('error.network'), 0); }
}

export async function api<T>(path: string, options: RequestInit = {}, retry = true): Promise<T> {
  const method = options.method ?? 'GET';
  if (method !== 'GET' && !csrfToken) {
    const response = await request('/api/auth/csrf/', { credentials: 'same-origin' });
    if (!response.ok) throw new ApiError(t('error.csrf'), response.status);
    csrfToken = (await response.json()).csrfToken;
  }
  const headers = new Headers(options.headers);
  if (!(options.body instanceof FormData)) headers.set('Content-Type', 'application/json');
  if (accessToken && !path.startsWith('/auth/')) headers.set('Authorization', `Bearer ${accessToken}`);
  if (csrfToken) headers.set('X-CSRFToken', csrfToken);
  const response = await request(`/api${path}`, { ...options, headers, credentials: 'same-origin' });
  if (response.status === 401 && retry && !path.startsWith('/auth/')) {
    await restoreSession();
    return api<T>(path, options, false);
  }
  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new ApiError(responseMessage(error, response.status), response.status);
  }
  return response.status === 204 ? undefined as T : response.json();
}

export async function restoreSession() {
  if (!refreshing) refreshing = api<{ accessToken: string; user: unknown }>('/auth/refresh/', { method: 'POST' }, false)
    .then(session => { setAccessToken(session.accessToken); return session; })
    .finally(() => { refreshing = null; });
  return refreshing;
}
