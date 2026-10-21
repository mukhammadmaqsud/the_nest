import type { Conversation } from './protocol';

export type ProfileRelationship = Pick<Conversation, 'version' | 'canSend' | 'requestStatus' | 'canRequest' | 'blocked' | 'blockedByMe'>;

export function profileConversation(privateAccount: boolean, relationship: ProfileRelationship | null, authenticated = true) {
  if (!privateAccount) return { label: 'profile.message', hint: 'chat.privateProfileHint' } as const;
  if (relationship?.canSend) return { label: 'chat.startConversation', hint: 'chat.privateConversationHint' } as const;
  if (relationship?.blocked || relationship?.canRequest === false || (relationship?.requestStatus === 'accepted' && relationship.canSend === false)) {
    return { label: 'chat.openConversation', hint: 'contacts.messagesRestricted' } as const;
  }
  if (relationship?.requestStatus === 'outgoing') return { label: 'chat.requestSent', hint: 'chat.requestSentHint' } as const;
  if (relationship?.requestStatus === 'incoming') return { label: 'chat.viewRequest', hint: 'chat.requestIncomingHint' } as const;
  if (relationship?.requestStatus === 'declined') return { label: 'chat.requestConversation', hint: 'chat.requestDeclinedHint' } as const;
  if (relationship || !authenticated) return { label: 'chat.requestConversation', hint: 'chat.privateRequestHint' } as const;
  // Unknown/offline state is neutral; opening the chat still checks permission on the server.
  return { label: 'chat.openConversation', hint: 'chat.privateProfileHint' } as const;
}
