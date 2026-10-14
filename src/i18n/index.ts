import { migrateBrowserStorage } from '../lib/brandMigration.ts';
import uz from './uz.json' with { type: 'json' };
import en from './en.json' with { type: 'json' };

migrateBrowserStorage();

export type Language = 'uz' | 'en';
export type TranslationKey = keyof typeof uz;
// English is ready for a future language selector. Uzbek is the default.
export const language: Language = typeof localStorage !== 'undefined' && localStorage.getItem('anordesk-language') === 'en' ? 'en' : 'uz';
export const locale = language === 'uz' ? 'uz-UZ' : 'en-US';
const messages = language === 'uz' ? uz : en;

export function t(key: TranslationKey, params: Record<string, string | number> = {}): string {
  return (messages[key] ?? en[key] ?? key).replace(/\{(\w+)\}/g, (placeholder, name: string) => String(params[name] ?? placeholder));
}

export const formatNumber = (value: number, options?: Intl.NumberFormatOptions) => new Intl.NumberFormat(locale, options).format(value);
export const formatDate = (value: Date | string | number, options?: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale, options).format(new Date(value));

export function setLanguage(next: Language) {
  localStorage.setItem('anordesk-language', next);
  window.location.reload();
}
