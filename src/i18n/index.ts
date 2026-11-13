import { migrateBrowserStorage } from '../lib/brandMigration.ts';
import uz from './uz.json' with { type: 'json' };
import en from './en.json' with { type: 'json' };

migrateBrowserStorage();

export type Language = 'uz' | 'en';
export type TranslationKey = keyof typeof uz;
// English is ready for a future language selector. Uzbek is the default.
function preferredLanguage(): Language {
  try { return typeof localStorage !== 'undefined' && localStorage.getItem('anordesk-language') === 'en' ? 'en' : 'uz'; }
  catch { return 'uz'; } // Browser privacy settings must not prevent app startup.
}
export const language: Language = preferredLanguage();
export const locale = language === 'uz' ? 'uz-UZ' : 'en-US';
const messages = language === 'uz' ? uz : en;

export function t(key: TranslationKey, params: Record<string, string | number> = {}): string {
  return (messages[key] ?? en[key] ?? key).replace(/\{(\w+)\}/g, (placeholder, name: string) => String(params[name] ?? placeholder));
}

export const formatNumber = (value: number, options?: Intl.NumberFormatOptions) => new Intl.NumberFormat(locale, options).format(value);
const uzMonths = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];
const uzMonthsShort = ['yan', 'fev', 'mar', 'apr', 'may', 'iyn', 'iyl', 'avg', 'sen', 'okt', 'noy', 'dek'];
const uzWeekdays: Record<string, string> = { Monday: 'dushanba', Tuesday: 'seshanba', Wednesday: 'chorshanba', Thursday: 'payshanba', Friday: 'juma', Saturday: 'shanba', Sunday: 'yakshanba' };

export function formatDate(value: Date | string | number, options?: Intl.DateTimeFormatOptions) {
  const date = new Date(value);
  if (language !== 'uz') return new Intl.DateTimeFormat(locale, options).format(date);
  // Some browsers ship incomplete Uzbek ICU data and display "M10" or English
  // weekdays. Use stable date parts and supply our own Uzbek names consistently.
  const zone = options?.timeZone ? { timeZone: options.timeZone } : {};
  const month = Number(new Intl.DateTimeFormat('en-GB', { ...zone, month: 'numeric' }).format(date)) - 1;
  const weekday = uzWeekdays[new Intl.DateTimeFormat('en-GB', { ...zone, weekday: 'long' }).format(date)];
  return new Intl.DateTimeFormat('en-GB', options).formatToParts(date).map(part => {
    if (part.type === 'month' && !/^\d+$/.test(part.value)) {
      return options?.month === 'long' || options?.dateStyle === 'long' || options?.dateStyle === 'full' ? uzMonths[month] : options?.month === 'narrow' ? uzMonths[month][0] : uzMonthsShort[month];
    }
    if (part.type === 'weekday') return options?.weekday === 'short' ? weekday.slice(0, 3) : options?.weekday === 'narrow' ? weekday[0] : weekday;
    return part.value;
  }).join('');
}

export function setLanguage(next: Language) {
  localStorage.setItem('anordesk-language', next);
  window.location.reload();
}
