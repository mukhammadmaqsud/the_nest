import type { TranslationKey } from '@/i18n';
import type { UserRole } from '@/store/useAuthStore';
import { isInstalledApp } from './appRuntime.ts';

// Keep the OAuth state cookie and callback on the same browser origin.
export const googleStartUrl = (role: UserRole) => `/api/auth/google/start/?role=${encodeURIComponent(role)}${isInstalledApp() ? '&app=1' : ''}`;
export function googleCallbackError(search: string): TranslationKey | null {
  const query = new URLSearchParams(search);
  if (!query.has('google_error')) return null;
  if (query.get('google_error') === 'device_limit') return 'devices.limitError';
  if (query.get('google_error') === 'teacher_registration_closed') return 'auth.teacherPaused';
  if (query.get('google_error') === 'teacher_mode_paused') return 'auth.teacherModePaused';
  if (query.get('google_error') === 'email_conflict') return 'auth.emailConflict';
  if (query.get('google_error') === 'cancelled') return 'Google sign-in was cancelled.';
  if (query.get('google_error') === 'configuration') return 'Google sign-in is currently unavailable.';
  if (query.get('google_error') === 'busy') return 'error.serverBusy';
  return 'Google sign-in was not completed. Please try again.';
}
