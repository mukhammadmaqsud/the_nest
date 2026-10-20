import { createContext, useContext } from 'react';
import type { useMessengerController } from './useMessenger';

export const MessengerContext = createContext<ReturnType<typeof useMessengerController> | null>(null);
export const useOptionalMessenger = () => useContext(MessengerContext);
export function useMessenger() {
  const chat = useOptionalMessenger();
  if (!chat) throw new Error('Messenger requires an authenticated account');
  return chat;
}

