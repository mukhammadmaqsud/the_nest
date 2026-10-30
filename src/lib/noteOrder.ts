import type { Note } from '@/store/useNorPadStore';

const created = (value: number) => {
  const timestamp = typeof value === 'number' ? value : Date.parse(String(value));
  return Number.isFinite(timestamp) ? timestamp : 0;
};

/** Creation order is stable across edits, opening pages and sync merges. */
export function inPageOrder<T extends Pick<Note, 'id' | 'createdAt'>>(notes: readonly T[]): T[] {
  return [...notes].sort((a, b) => created(a.createdAt) - created(b.createdAt) || a.id.localeCompare(b.id));
}
