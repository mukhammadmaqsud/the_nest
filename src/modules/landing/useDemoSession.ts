import { createContext, useContext, type Dispatch, type SetStateAction } from 'react';
import type { RubyMode } from '@/modules/ruby/ruby';

export interface DemoTimer { mode: number; duration: number; remaining: number; running: boolean; deadline: number; task: string }
export interface DemoMessage { id: string; text: string; mine: boolean; time: string }
interface DemoSession {
  accountHome?: string;
  timer: DemoTimer; setTimer: Dispatch<SetStateAction<DemoTimer>>;
  aiMode: RubyMode; setAiMode: Dispatch<SetStateAction<RubyMode>>;
  quizChoice: number | null; setQuizChoice: Dispatch<SetStateAction<number | null>>;
  chatDraft: string; setChatDraft: Dispatch<SetStateAction<string>>;
  messages: DemoMessage[]; setMessages: Dispatch<SetStateAction<DemoMessage[]>>;
}
export const DemoSessionContext = createContext<DemoSession | null>(null);

export function useDemoSession() {
  const session = useContext(DemoSessionContext);
  if (!session) throw new Error('Product examples need a DemoSessionProvider');
  return session;
}
