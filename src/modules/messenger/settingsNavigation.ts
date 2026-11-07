import type { TranslationKey } from '@/i18n';
export type MessengerSettingsPage = 'settings' | 'account' | 'privacy' | 'appearance' | 'updates' | 'blocked' | 'devices';
export type MessengerMenuPage = 'menu' | MessengerSettingsPage;

export function linkedSettingsPage(value: string | null): MessengerSettingsPage | null {
  return value === 'settings' || value === 'account' || value === 'privacy' || value === 'appearance' || value === 'updates' || value === 'blocked' || value === 'devices' ? value : null;
}
export const settingsTitles: Record<MessengerSettingsPage, TranslationKey> = {
  settings: 'messengerSettings.title', account: 'messengerSettings.account', privacy: 'messengerSettings.privacy',
  appearance: 'messengerSettings.appearance', updates: 'appUpdate.title', blocked: 'contacts.blocked',
  devices: 'profileSettings.devices',
};
