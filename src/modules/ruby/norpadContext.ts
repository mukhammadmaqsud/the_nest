import type { Note } from '@/store/useNorPadStore';
import { extractPlainText, parseLegacyContent } from '@/modules/norpad/utils';
import { replyDocument, type RubyNoteContext, type RubyReply } from './ruby';

export const MAX_NOTE_CONTEXT = 12000;
const clip = (text: string, length: number) => {
  const value = text.slice(0, length), last = value.charCodeAt(value.length - 1);
  return last >= 0xd800 && last <= 0xdbff ? value.slice(0, -1) : value;
};

/** Snapshot only the selected page, including unsynced edits on this device. */
export function noteContext(note: Note): RubyNoteContext {
  const text = extractPlainText(note.content);
  return { id: note.id, title: clip(note.title, 200), text: clip(text, MAX_NOTE_CONTEXT), truncated: text.length > MAX_NOTE_CONTEXT };
}

/** Preserve every existing rich-text node; AI output is added at the end. */
export function appendReply(content: string, reply: RubyReply): string | null {
  const original = parseLegacyContent(content);
  if (typeof original === 'string' && original !== '') return null;
  if (typeof original !== 'string' && (!original || original.type !== 'doc' || (original.content !== undefined && !Array.isArray(original.content)))) return null;
  const existing = original === '' ? [] : (original.content ?? []) as unknown[];
  const generated = JSON.parse(replyDocument(reply)) as { content: unknown[] };
  return JSON.stringify({ ...(original === '' ? {} : original), type: 'doc', content: [
    ...existing,
    ...(existing.length ? [{ type: 'horizontalRule' }] : []),
    ...(reply.title ? [{ type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: reply.title }] }] : []),
    ...generated.content,
  ] });
}
