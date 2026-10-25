import { useState, type ReactNode } from 'react';
import { t } from '@/i18n';
import type { RubyMode } from '@/modules/ruby/ruby';

import { DemoSessionContext, type DemoTimer, type DemoMessage } from './useDemoSession';

// One anonymous, in-memory study session across the page's real UI examples.
// Account stores, saved conversations and provider endpoints are never used here.
export function DemoSessionProvider({ children, accountHome }: { children: ReactNode; accountHome?: string }) {
  const [timer, setTimer] = useState<DemoTimer>(() => ({ mode: 0, duration: 1500, remaining: 1500, running: false, deadline: 0, task: t('welcome.sampleTitle') }));
  const [aiMode, setAiMode] = useState<RubyMode>('mentor');
  const [quizChoice, setQuizChoice] = useState<number | null>(null);
  const [chatDraft, setChatDraft] = useState('');
  const [messages, setMessages] = useState<DemoMessage[]>(() => [{ id: 'example1', text: t('welcome.chat1'), mine: false, time: '14:20' }, { id: 'example2', text: t('welcome.chat2'), mine: true, time: '14:21' }]);
  return <DemoSessionContext.Provider value={{ accountHome, timer, setTimer, aiMode, setAiMode, quizChoice, setQuizChoice, chatDraft, setChatDraft, messages, setMessages }}>{children}</DemoSessionContext.Provider>;
}
