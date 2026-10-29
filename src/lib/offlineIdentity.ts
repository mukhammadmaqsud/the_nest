import type { AuthUser } from '@/store/useAuthStore';

const key = 'anordesk-offline-identity-v1';
const maxAge = 7 * 24 * 60 * 60 * 1000;

// A local workspace identity, never a credential or permission to call the API.
// Only the last online-verified student can reopen their device's existing data.
export function rememberOfflineIdentity(user: AuthUser) {
  try {
    if (user.role !== 'STUDENT') { forgetOfflineIdentity(); return; }
    const profile = user.profile;
    localStorage.setItem(key, JSON.stringify({ version: 1, verifiedAt: Date.now(), user: {
      id: user.id, name: user.name, email: '', role: 'STUDENT', profile: {
        role: 'STUDENT', nickname: profile.nickname, name: profile.name, avatar: null,
        bio: '', interests: [], socials: {}, currentGoal: '', isPublic: false,
        onboardingComplete: profile.onboardingComplete, focusSeconds: profile.focusSeconds,
      },
    } }));
  } catch { /* Storage restrictions must not prevent ordinary online sign-in. */ }
}

export function forgetOfflineIdentity() {
  try { localStorage.removeItem(key); } catch { /* No persistent offline access. */ }
}

export function readOfflineIdentity(): AuthUser | null {
  try {
    const data = JSON.parse(localStorage.getItem(key) ?? 'null');
    if (data?.version !== 1 || !Number.isFinite(data.verifiedAt) || data.verifiedAt > Date.now()
      || Date.now() - data.verifiedAt > maxAge || data.user?.role !== 'STUDENT'
      || typeof data.user.id !== 'string' || !data.user.id || data.user.profile?.role !== 'STUDENT'
      || typeof data.user.profile.nickname !== 'string') return null;
    return data.user as AuthUser;
  } catch { return null; }
}

export const isDeviceOffline = () => typeof navigator !== 'undefined' && navigator.onLine === false;
