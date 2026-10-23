export type RubyMode = 'explain' | 'summary' | 'plan' | 'practice';
export interface RubyReply { title: string; sections: { heading: string; body: string }[]; question: string }
export interface RubyTurn { id: string; mode: RubyMode; prompt: string; reply: RubyReply; noteId?: string }
export interface RubyConversation { id: string; title: string; updatedAt: string; turnCount: number }
export interface RubyPending { id: string; mode: RubyMode; prompt: string; status: 'PENDING' | 'FAILED'; errorCode: string }
export interface RubyConversationDetail extends RubyConversation { turns: RubyTurn[]; pending: RubyPending | null }
export const rubyModes: RubyMode[] = ['explain', 'summary', 'plan', 'practice'];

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
  const paragraph = (text: string) => ({ type: 'paragraph', ...(text ? { content: [{ type: 'text', text }] } : {}) });
  return JSON.stringify({ type: 'doc', content: [
    ...reply.sections.flatMap(section => [
      { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: section.heading }] },
      ...section.body.split('\n').map(paragraph),
    ]),
    ...(reply.question ? [paragraph(reply.question)] : []),
  ] });
}
