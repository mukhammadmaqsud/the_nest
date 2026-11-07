import { formatNumber, t } from '@/i18n';

/** The same readable study duration on dashboard, profile and timer. */
export function studyDuration(seconds: number) {
  const total = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  const minutes = Math.floor(total / 60);
  if (total > 0 && minutes < 1) return `${formatNumber(total)} ${t('secondsShort')}`;
  const hours = Math.floor(minutes / 60);
  return [hours ? `${formatNumber(hours)} ${t('hoursShort')}` : '', minutes % 60 || !hours ? `${formatNumber(minutes % 60)} ${t('minutesShort')}` : ''].filter(Boolean).join(' ');
}
