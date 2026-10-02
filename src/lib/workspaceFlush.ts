let handler: (() => Promise<void>) | null = null;
export const setWorkspaceFlush = (next: (() => Promise<void>) | null) => { handler = next; };
export async function flushWorkspace() { if (handler) await handler(); }
