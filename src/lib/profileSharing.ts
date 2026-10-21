const nicknamePattern = /^[a-z0-9_-]{1,40}$/;
const returnKey = 'anordesk-profile-return';

export function publicProfilePath(nickname: string) {
  const value = nickname.trim().toLowerCase();
  return nicknamePattern.test(value) ? `/u/${encodeURIComponent(value)}` : null;
}

export function publicProfileUrl(nickname: string, origin = window.location.origin) {
  const path = publicProfilePath(nickname);
  return path ? new URL(path, origin).href : '';
}

export function rememberProfileReturn(nickname: string) {
  const path = publicProfilePath(nickname);
  try { if (path) sessionStorage.setItem(returnKey, path); } catch { /* Storage may be disabled. */ }
}

export function pendingProfileReturn() {
  try {
    const path = sessionStorage.getItem(returnKey);
    const nickname = path?.match(/^\/u\/([a-z0-9_-]{1,40})$/)?.[1];
    return nickname ? publicProfilePath(nickname) : null;
  } catch { return null; }
}

export function clearProfileReturn() {
  try { sessionStorage.removeItem(returnKey); } catch { /* Storage may be disabled. */ }
}
