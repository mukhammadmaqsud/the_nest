import { t } from '@/i18n';
import { create } from 'zustand';
import { api, ApiError, restoreSession, setAccessToken, setSessionExpiredHandler, setAccessTokenHandler, setLocalWorkspaceOnly } from '@/lib/api';
import { forgetOfflineIdentity, isDeviceOffline, readOfflineIdentity, rememberOfflineIdentity } from '@/lib/offlineIdentity';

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
export interface AuthUser { id: string; name: string; email: string; role: UserRole; isStaff?: boolean; teacherModeEnabled?: boolean; profile: Profile }
export interface LoginInput { email: string; password: string }
export interface RegisterInput extends LoginInput { name: string; nickname: string; role: UserRole }
interface AuthState {
  user: AuthUser | null; isAuthenticated: boolean; offlineSession: boolean; accessToken: string | null; isLoading: boolean; isInitializing: boolean; sessionError: string | null; sessionRetryAt: number | null;
  login: (input: LoginInput) => Promise<AuthUser>;
  register: (input: RegisterInput) => Promise<AuthUser>;
  recoverDevices: () => Promise<AuthUser>;
  logout: () => Promise<void>; initialize: () => Promise<void>;
  updateProfile: (data: FormData | Partial<Profile>) => Promise<void>;
}
type Session = { user: AuthUser; accessToken: string };
let initializing: Promise<void> | null = null;
let initializingRevision = -1;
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
      // Retrying before Retry-After just repeats a locally blocked request.
      // Other client errors need sign-in/CSRF recovery, not network retries.
      if (error instanceof ApiError && (error.retryAfter || (error.status >= 400 && error.status < 500))) throw error;
      if (isDeviceOffline() || (error instanceof ApiError && error.status === 0 && readOfflineIdentity())) throw error;
    }
  }
  throw lastError;
}

export const useAuthStore = create<AuthState>((set) => {
  const openLocalSession = (cached: AuthUser) => {
    // Local data access never grants API authentication. Re-verify online
    // before replaying any queued workspace changes.
    sessionRevision++;
    setAccessToken(null);
    setLocalWorkspaceOnly(true);
    set({ user: cached, offlineSession: true, isAuthenticated: false, accessToken: null,
      isLoading: false, isInitializing: false, sessionError: null, sessionRetryAt: null });
  };
  setAccessTokenHandler(accessToken => set({ accessToken }));
  setSessionExpiredHandler(() => {
    sessionRevision++;
    forgetOfflineIdentity();
    setLocalWorkspaceOnly(false);
    set({ user: null, accessToken: null, isAuthenticated: false, offlineSession: false, isLoading: false, isInitializing: false, sessionError: null, sessionRetryAt: null });
  });
  const authenticate = async (path: string, input: object) => {
    const revision = ++sessionRevision;
    // Explicit sign-in must stand on the submitted credentials, even if an old
    // account or session restore was present before this attempt.
    setAccessToken(null);
    forgetOfflineIdentity();
    setLocalWorkspaceOnly(false);
    set({ user: null, accessToken: null, isAuthenticated: false, offlineSession: false, isLoading: true, isInitializing: false, sessionError: null, sessionRetryAt: null });
    try {
      const session = await api<Session>(path, { method: 'POST', body: JSON.stringify(input) });
      if (revision !== sessionRevision) throw new ApiError(t('error.expired'), 401);
      setAccessToken(session.accessToken, session.user.id);
      rememberOfflineIdentity(session.user);
      set({ ...session, isAuthenticated: true });
      return session.user;
    } finally { if (revision === sessionRevision) set({ isLoading: false }); }
  };
  return {
    user: null, isAuthenticated: false, offlineSession: false, accessToken: null, isLoading: true, isInitializing: true, sessionError: null, sessionRetryAt: null,
    login: input => authenticate('/auth/login/', input),
    register: input => authenticate('/auth/register/', input),
    recoverDevices: () => authenticate('/auth/devices/recovery/confirm/', { confirm: true }),
    initialize: (): Promise<void> => {
      if (isDeviceOffline() && !initializing && !useAuthStore.getState().isAuthenticated && !useAuthStore.getState().offlineSession) {
        const cached = readOfflineIdentity();
        if (cached) {
          openLocalSession(cached);
          // Local tools open immediately. Still verify the cookie in the
          // background: the browser's offline flag can be a false signal.
        }
      }
      if (initializing && initializingRevision !== sessionRevision) {
        return initializing.then(() => useAuthStore.getState().initialize());
      }
      if ((useAuthStore.getState().sessionRetryAt ?? 0) > Date.now()) return Promise.resolve();
      if (!initializing) {
        const revision = sessionRevision;
        initializingRevision = revision;
        const reconnecting = useAuthStore.getState().offlineSession;
        set({ isLoading: !reconnecting, isInitializing: !reconnecting, sessionRetryAt: null });
        initializing = (async () => {
          try {
            const session = await restorePersistedSession();
            if (revision === sessionRevision) {
              rememberOfflineIdentity(session.user);
              setLocalWorkspaceOnly(false);
              set({ ...session, isAuthenticated: true, offlineSession: false, sessionError: null, sessionRetryAt: null });
            }
          } catch (error) {
            if (revision !== sessionRevision) return;
            if (error instanceof ApiError && (error.status === 401 || deviceLimit(error))) {
              setAccessToken(null);
              forgetOfflineIdentity();
              setLocalWorkspaceOnly(false);
              set({ user: null, accessToken: null, isAuthenticated: false, offlineSession: false,
                sessionError: deviceLimit(error) ? error.message : null, sessionRetryAt: null });
            } else {
              // A sleeping backend or offline connection does not mean logout.
              const cached = (isDeviceOffline() || (error instanceof ApiError && error.status === 0)) ? readOfflineIdentity() : null;
              if (cached) openLocalSession(cached);
              else if (!reconnecting) set({
                sessionError: error instanceof ApiError && error.status >= 400 && error.status < 500 ? error.message : t('Unable to restore your session. Check your connection and retry.'),
                sessionRetryAt: error instanceof ApiError && error.retryAfter ? Date.now() + error.retryAfter * 1000 : null,
              });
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
      if (useAuthStore.getState().offlineSession) {
        setAccessToken(null);
        forgetOfflineIdentity();
        setLocalWorkspaceOnly(false);
        set({ user: null, accessToken: null, isAuthenticated: false, offlineSession: false, isLoading: false, isInitializing: false, sessionError: null });
        return;
      }
      try { await api('/auth/logout/', { method: 'POST' }); }
      catch (error) {
        if (revision === sessionRevision) set({ isLoading: false, isInitializing: false });
        throw error;
      }
      if (revision !== sessionRevision) return;
      setAccessToken(null);
      forgetOfflineIdentity();
      setLocalWorkspaceOnly(false);
      set({ user: null, accessToken: null, isAuthenticated: false, offlineSession: false, isLoading: false, isInitializing: false, sessionError: null, sessionRetryAt: null });
    },
    updateProfile: async data => {
      const revision = sessionRevision;
      const owner = useAuthStore.getState().user?.id;
      const user = await api<AuthUser>('/me/', { method: 'PATCH', body: data instanceof FormData ? data : JSON.stringify(data) });
      if (revision !== sessionRevision || owner !== user.id || useAuthStore.getState().user?.id !== owner) throw new ApiError(t('error.expired'), 401);
      set({ user });
      rememberOfflineIdentity(user);
    },
  };
});
