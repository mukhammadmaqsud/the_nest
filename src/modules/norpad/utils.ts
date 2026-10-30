import { t, formatDate } from '@/i18n';
/**
 * NorPad shared utilities — self-contained, no React dep.
 */

// ─── Time ─────────────────────────────────────────────────────────────────────

export function relativeTime(timestamp: number): string {
  const diff = Date.now() - timestamp;
  const seconds = Math.floor(diff / 1000);
  if (seconds < 60) return t("just now");
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return t('minutesAgo', { count: minutes });
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return t('hoursAgo', { count: hours });
  const days = Math.floor(hours / 24);
  if (days === 1) return t("Yesterday");
  if (days < 7) return t('daysAgo', { count: days });
  return formatDate(timestamp, {
    month: 'short',
    day: 'numeric',
  });
}

// ─── Text stats ───────────────────────────────────────────────────────────────

/** Counts whitespace-separated words in a plain-text string. */
export function wordCount(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

/** Characters excluding whitespace. */
export function charCount(text: string): number {
  return text.replace(/\s/g, '').length;
}

// ─── Tiptap content helpers ───────────────────────────────────────────────────

/**
 * Phase 2 notes stored raw plain text; Phase 2.5 stores Tiptap JSON strings.
 * This function detects the format and normalises to a Tiptap-compatible value:
 *   • Tiptap JSON → returns the parsed object (ready for `editor.setContent`)
 *   • Legacy plain text → wraps each line in a paragraph node
 *   • Empty string → returns empty string (Tiptap clears the doc)
 */
export function parseLegacyContent(raw: string): Record<string, unknown> | string {
  if (!raw) return '';
  const trimmed = raw.trim();

  // Try to parse as Tiptap JSON
  if (trimmed.startsWith('{')) {
    try {
      return JSON.parse(raw) as Record<string, unknown>;
    } catch {
      /* not valid JSON — fall through */
    }
  }

  // Legacy plain text — convert to a minimal Tiptap document
  return {
    type: 'doc',
    content: raw
      .split('\n')
      .map((line) => ({
        type: 'paragraph',
        ...(line
          ? { content: [{ type: 'text', text: line }] }
          : {}),
      })),
  };
}

/**
 * Recursively extracts plain text from a Tiptap JSON string.
 * Useful when you need word count without an active editor instance.
 */
export function extractPlainText(tiptapJson: string): string {
  if (!tiptapJson) return '';
  try {
    const doc = JSON.parse(tiptapJson) as { content?: unknown[] };
    return walkNodes(doc.content ?? []).trim();
  } catch {
    return tiptapJson; // fallback: treat as raw plain text
  }
}

function walkNodes(nodes: unknown[]): string {
  return nodes
    .map((node) => {
      if (!node || typeof node !== 'object') return '';
      const n = node as { text?: string; content?: unknown[]; type?: string };
      if (typeof n.text === 'string') return n.text;
      if (n.type === 'hardBreak') return '\n';
      const text = Array.isArray(n.content) ? walkNodes(n.content) : '';
      if (['tableCell', 'tableHeader'].includes(n.type ?? '')) return `${text.trimEnd()}\t`;
      return ['paragraph', 'heading', 'codeBlock', 'detailsSummary', 'tableRow'].includes(n.type ?? '') ? `${text}\n` : text;
    })
    .join('');
}
