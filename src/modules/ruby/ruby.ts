import { markdownDocument } from './markdown';

export type RubyMode = 'general' | 'mentor' | 'plan' | 'practice';
export interface RubyNoteContext { id: string; title: string; text: string; truncated: boolean }
export interface RubyReply { title: string; sections: { heading: string; body: string }[]; question: string }
export interface RubyTurn { id: string; mode: RubyMode; prompt: string; reply: RubyReply; noteId?: string; noteContext?: RubyNoteContext; appendedNoteId?: string }
export interface RubyConversation { id: string; title: string; updatedAt: string; pinnedAt?: string | null; turnCount: number }
export interface RubyPending { id: string; mode: RubyMode; prompt: string; status: 'PENDING' | 'FAILED'; errorCode: string; noteContext?: RubyNoteContext }
export interface RubyConversationDetail extends RubyConversation { turns: RubyTurn[]; pending: RubyPending | null }
export const rubyModes: RubyMode[] = ['general', 'mentor', 'plan', 'practice'];
export function normalizeMode(mode: string): RubyMode {
  return mode === 'explain' || mode === 'summary' ? 'mentor' : rubyModes.includes(mode as RubyMode) ? mode as RubyMode : 'general';
}

export function replyText(reply: RubyReply) {
  return [reply.title, ...reply.sections.map(section => `${section.heading}\n${section.body}`), reply.question].filter(Boolean).join('\n\n');
}

export function studyHistory(turns: RubyTurn[]) {
  const history: { role: 'user' | 'model'; text: string }[] = [];
  let size = 0;
  for (const turn of turns.slice(-3).reverse()) {
    const text = JSON.stringify(turn.reply);
    if (text.length > 7000 || size + text.length + turn.prompt.length > 18000) break;
    history.unshift({ role: 'user', text: turn.prompt }, { role: 'model', text });
    size += text.length + turn.prompt.length;
  }
  return history;
}

export function replyDocument(reply: RubyReply) {
  return JSON.stringify({ type: 'doc', content: [
    ...reply.sections.flatMap(section => [
      ...(section.heading ? [{ type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: section.heading }] }] : []),
      ...markdownDocument(section.body),
    ]),
    ...markdownDocument(reply.question),
  ] });
}
