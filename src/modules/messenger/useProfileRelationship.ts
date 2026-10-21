import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useAuthStore } from '@/store/useAuthStore';
import { useOptionalMessenger } from './MessengerContext';
import type { ProfileRelationship } from './profileConversation';

export function useProfileRelationship(peerId: string | undefined, privateAccount: boolean) {
  const viewerId = useAuthStore(state => state.user?.id);
  const chat = useOptionalMessenger();
  const connection = chat?.status;
  const [loaded, setLoaded] = useState<{ viewerId: string; peerId: string; value: ProfileRelationship } | null>(null);
  useEffect(() => {
    if (!privateAccount || !viewerId || !peerId || viewerId === peerId) return;
    let alive = true;
    const controller = new AbortController();
    void api<ProfileRelationship>(`/messenger/relationship/${encodeURIComponent(peerId)}/`, { signal: controller.signal }).then(value => {
      if (alive) setLoaded({ viewerId, peerId, value });
    }).catch(() => { /* The neutral action still opens the authoritative chat when lookup is unavailable. */ });
    return () => { alive = false; controller.abort(); };
  }, [peerId, privateAccount, viewerId, connection]);
  const live = viewerId && chat?.userId === viewerId ? chat.conversations.find(row => row.peer.id === peerId) : undefined;
  const remote = loaded && loaded.viewerId === viewerId && loaded.peerId === peerId ? loaded.value : null;
  // An HTTP response started before a live acceptance/block update must not undo that update.
  return live && (!remote || live.version >= remote.version) ? live : remote;
}
