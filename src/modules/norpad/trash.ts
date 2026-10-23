import { api, ApiError } from '@/lib/api';
import { flushWorkspace } from '@/lib/workspaceFlush';
import { useAuthStore } from '@/store/useAuthStore';
import { useNorPadStore } from '@/store/useNorPadStore';

export type TrashKind = 'NOTE' | 'NOTEBOOK';
export interface TrashItem { id: number; kind: TrashKind; title: string; deletedAt: string }
export interface TrashPage { items: TrashItem[]; count: number; next: number | null; revision: number }

export async function moveToTrash(kind: TrashKind, objectId: string) {
  const owner = useAuthStore.getState().user?.id;
  const check = () => { if (!owner || useAuthStore.getState().user?.id !== owner) throw new ApiError('Session changed.', 401); };
  // Save the very last characters before the server archives them atomically.
  await flushWorkspace(true); check();
  const current = await api<{ revision: number }>('/workspace/'); check();
  await api('/norpad/trash/move/', { method: 'POST', body: JSON.stringify({ revision: current.revision, kind, objectId }) }); check();
  if (kind === 'NOTE') useNorPadStore.getState().deleteNote(objectId);
  else useNorPadStore.getState().deleteNotebook(objectId);
  await flushWorkspace(true);
}
