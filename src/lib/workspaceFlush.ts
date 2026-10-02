let handler: (() => Promise<void>) | null = null;
let flushEditor: (() => void) | null = null;
export function registerEditorFlush(next: () => void) {
  flushEditor = next;
  return () => { if (flushEditor === next) flushEditor = null; };
}
export function flushPendingEditor() { flushEditor?.(); }
export const setWorkspaceFlush = (next: (() => Promise<void>) | null) => { handler = next; };
export async function flushWorkspace() { flushPendingEditor(); if (handler) await handler(); }
