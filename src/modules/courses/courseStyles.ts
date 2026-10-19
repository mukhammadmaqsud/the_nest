import { t } from '@/i18n';
import { ApiError } from '@/lib/api';

export const fieldClass =
  'w-full rounded-xl border border-white/10 bg-white/[0.03] px-3 py-3 text-zinc-100 outline-none transition focus:border-accent placeholder:text-zinc-600';
export const buttonClass =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-sm font-medium text-accent-foreground transition hover:brightness-110 disabled:cursor-wait disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-soft';
export const secondaryClass =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-white/10 px-4 py-2.5 text-sm text-zinc-300 transition hover:bg-white/5 disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-soft';

export function courseError(error: unknown) {
  const code = error instanceof ApiError ? (error.details as { code?: string } | null)?.code : null;
  if (code === 'publish_empty') return t('course.publishEmpty');
  if (code === 'last_published_lesson') return t('course.lastLesson');
  if (error instanceof ApiError && error.status === 400) return t('course.validation');
  return error instanceof Error ? error.message : t('error.generic');
}
