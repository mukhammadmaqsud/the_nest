import { t } from '@/i18n';
import { ApiError } from '@/lib/api';

export const fieldClass =
  'w-full rounded-xl border border-white/10 bg-white/[0.03] px-3 py-3 text-zinc-100 outline-none transition focus:border-accent placeholder:text-zinc-400';
export const buttonClass = 'app-button app-button-primary';
export const secondaryClass = 'app-button app-button-secondary';

export function courseError(error: unknown) {
  const code = error instanceof ApiError ? (error.details as { code?: string } | null)?.code : null;
  if (code === 'publish_empty') return t('course.publishEmpty');
  if (code === 'last_published_lesson') return t('course.lastLesson');
  if (error instanceof ApiError && error.status === 400) return t('course.validation');
  return error instanceof Error ? error.message : t('error.generic');
}
