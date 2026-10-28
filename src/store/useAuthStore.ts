import { t } from '@/i18n';
import { create } from 'zustand';
import { api, ApiError, restoreSession, setAccessToken, setSessionExpiredHandler, setAccessTokenHandler } from '@/lib/api';

export type UserRole = 'STUDENT' | 'TEACHER';
export interface Profile {
  id?: string;
  role: UserRole;
  nickname: string; name: string; bio: string; avatar: string | null;
  interests: string[]; socials: Record<string, string>; currentGoal: string;
  isPublic: boolean; onboardingComplete: boolean; focusSeconds: number;
  phoneNumber?: string; phoneVisibility?: 'nobody' | 'contacts' | 'everyone'; phoneVerified?: boolean;
  messagePolicy?: 'everyone' | 'requests' | 'contacts';
}
export interface AuthUser { id: string; name: string; email: string; role: UserRole; profile: Profile }
export interface LoginInput { email: string; password: string }
export interface RegisterInput extends LoginInput { name: string; nickname: string; role: UserRole }
interface AuthState {
  user: AuthUser | null; isAuthenticated: boolean; accessToken: string | null; isLoading: boolean; isInitializing: boolean; sessionError: string | null;
  login: (input: LoginInput) => Promise<AuthUser>;
  register: (input: RegisterInput) => Promise<AuthUser>;
  recoverDevices: () => Promise<AuthUser>;
  logout: () => Promise<void>; initialize: () => Promise<void>;
  updateProfile: (data: FormData | Partial<Profile>) => Promise<void>;
}
type Session = { user: AuthUser; accessToken: string };
let initializing: Promise<void> | null = null;
let sessionRevision = 0;
const restoreRetryDelays = [0, 750, 2_000];
const deviceLimit = (error: unknown) => error instanceof ApiError && error.details && typeof error.details === 'object' && 'code' in error.details && error.details.code === 'device_limit';
const wait = (milliseconds: number) => new Promise(resolve => setTimeout(resolve, milliseconds));

async function restorePersistedSession(): Promise<Session> {
  let lastError: unknown;
  for (const delay of restoreRetryDelays) {
    if (delay) await wait(delay);
    try { return await restoreSession() as Session; }
    catch (error) {
      lastError = error;
      // A 401 means the persistent refresh cookie is absent or expired. Network
      // and server errors may simply be a sleeping Render instance, so retry.
      if (error instanceof ApiError && (error.status === 401 || deviceLimit(error))) throw error;
    }
  }
  throw lastError;
}

export const useAuthStore = create<AuthState>((set) => {
  setAccessTokenHandler(accessToken => set({ accessToken }));
  setSessionExpiredHandler(() => {
    sessionRevision++;
    set({ user: null, accessToken: null, isAuthenticated: false, isLoading: false, isInitializing: false, sessionError: null });
  });
  const authenticate = async (path: string, input: object) => {
    const revision = ++sessionRevision;
    // Explicit sign-in must stand on the submitted credentials, even if an old
    // account or session restore was present before this attempt.
    setAccessToken(null);
    set({ user: null, accessToken: null, isAuthenticated: false, isLoading: true, isInitializing: false, sessionError: null });
    try {
      const session = await api<Session>(path, { method: 'POST', body: JSON.stringify(input) });
      if (revision !== sessionRevision) throw new ApiError(t('error.expired'), 401);
      setAccessToken(session.accessToken, session.user.id);
      set({ ...session, isAuthenticated: true });
      return session.user;
    } finally { if (revision === sessionRevision) set({ isLoading: false }); }
  };
  return {
    user: null, isAuthenticated: false, accessToken: null, isLoading: true, isInitializing: true, sessionError: null,
    login: input => authenticate('/auth/login/', input),
    register: input => authenticate('/auth/register/', input),
    recoverDevices: () => authenticate('/auth/devices/recovery/confirm/', { confirm: true }),
    initialize: () => {
      if (!initializing) {
        const revision = sessionRevision;
        set({ isLoading: true, isInitializing: true, sessionError: null });
        initializing = (async () => {
          try {
            const session = await restorePersistedSession();
            if (revision === sessionRevision) set({ ...session, isAuthenticated: true });
          } catch (error) {
            if (revision !== sessionRevision) return;
            if (error instanceof ApiError && error.status === 401) {
              setAccessToken(null);
              set({ user: null, accessToken: null, isAuthenticated: false });
            } else {
              // A sleeping backend or offline connection does not mean logout.
              set({ sessionError: deviceLimit(error) && error instanceof Error ? error.message : t('Unable to restore your session. Check your connection and retry.') });
            }
          } finally {
            if (revision === sessionRevision) set({ isLoading: false, isInitializing: false });
            initializing = null;
          }
        })();
      }
      return initializing;
    },
    logout: async () => {
      const revision = ++sessionRevision;
      try { await api('/auth/logout/', { method: 'POST' }); }
      catch (error) {
        if (revision === sessionRevision) set({ isLoading: false, isInitializing: false });
        throw error;
      }
      if (revision !== sessionRevision) return;
      setAccessToken(null);
      set({ user: null, accessToken: null, isAuthenticated: false, isLoading: false, isInitializing: false, sessionError: null });
    },
    updateProfile: async data => {
      const revision = sessionRevision;
      const owner = useAuthStore.getState().user?.id;
      const user = await api<AuthUser>('/me/', { method: 'PATCH', body: data instanceof FormData ? data : JSON.stringify(data) });
      if (revision !== sessionRevision || owner !== user.id || useAuthStore.getState().user?.id !== owner) throw new ApiError(t('error.expired'), 401);
      set({ user });
    },
  };
});
