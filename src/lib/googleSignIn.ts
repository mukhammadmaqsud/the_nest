import type { TranslationKey } from '@/i18n';
import type { UserRole } from '@/store/useAuthStore';

// Keep the OAuth state cookie and callback on the same browser origin.
export const googleStartUrl = (role: UserRole) => `/api/auth/google/start/?role=${encodeURIComponent(role)}`;
export function googleCallbackError(search: string): TranslationKey | null {
  const query = new URLSearchParams(search);
  if (!query.has('google_error')) return null;
  if (query.get('google_error') === 'device_limit') return 'devices.limitError';
  if (query.get('google_error') === 'cancelled') return 'Google sign-in was cancelled.';
  if (query.get('google_error') === 'configuration') return 'Google sign-in is currently unavailable.';
  return 'Google sign-in was not completed. Please try again.';
}
