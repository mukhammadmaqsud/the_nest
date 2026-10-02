let accessToken: string | null = null;
let csrfToken = '';
let refreshing: Promise<{ accessToken: string; user: unknown }> | null = null;
export const setAccessToken = (token: string | null) => { accessToken = token; };

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) { super(message); this.status = status; }
}

export async function api<T>(path: string, options: RequestInit = {}, retry = true): Promise<T> {
  const method = options.method ?? 'GET';
  if (method !== 'GET' && !csrfToken) {
    const response = await fetch('/api/auth/csrf/', { credentials: 'same-origin' });
    csrfToken = (await response.json()).csrfToken;
  }
  const headers = new Headers(options.headers);
  if (!(options.body instanceof FormData)) headers.set('Content-Type', 'application/json');
  if (accessToken && !path.startsWith('/auth/')) headers.set('Authorization', `Bearer ${accessToken}`);
  if (csrfToken) headers.set('X-CSRFToken', csrfToken);
  const response = await fetch(`/api${path}`, { ...options, headers, credentials: 'same-origin' });
  if (response.status === 401 && retry && !path.startsWith('/auth/')) {
    await restoreSession();
    return api<T>(path, options, false);
  }
  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new ApiError(typeof error.detail === 'string' ? error.detail : JSON.stringify(error), response.status);
  }
  return response.status === 204 ? undefined as T : response.json();
}

export async function restoreSession() {
  if (!refreshing) refreshing = api<{ accessToken: string; user: unknown }>('/auth/refresh/', { method: 'POST' }, false)
    .then(session => { setAccessToken(session.accessToken); return session; })
    .finally(() => { refreshing = null; });
  return refreshing;
}
