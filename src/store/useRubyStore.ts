import { create } from 'zustand';
import { api, ApiError } from '@/lib/api';
import { language, t, type TranslationKey } from '@/i18n';
import { useAuthStore } from './useAuthStore';
import { useNorPadStore } from './useNorPadStore';
import { flushPendingEditor } from '@/lib/workspaceFlush';
import { replyDocument, studyHistory, type RubyMode, type RubyReply, type RubyTurn } from '@/modules/ruby/ruby';

interface RubyState {
  draft: string; mode: RubyMode; turns: RubyTurn[]; busy: boolean; error: string;
  setDraft: (draft: string) => void; setMode: (mode: RubyMode) => void;
  send: () => Promise<void>; clear: () => void; save: (id: string) => string | null;
}
const initial = () => ({ draft: '', mode: 'explain' as RubyMode, turns: [] as RubyTurn[], busy: false, error: '' });
let controller: AbortController | null = null;
let revision = 0;
const errors: Record<string, TranslationKey> = {
  ruby_not_configured: 'ruby.notConfigured', ruby_limit: 'ruby.limit', ruby_busy: 'ruby.providerBusy',
  ruby_blocked: 'ruby.blocked', ruby_invalid_response: 'ruby.invalidResponse', ruby_unavailable: 'ruby.unavailable',
};

// Session memory only. Nothing is persisted or sent until the user presses Send.
export const useRubyStore = create<RubyState>((set, get) => ({
  ...initial(), setDraft: draft => set({ draft }), setMode: mode => set({ mode, error: '' }),
  clear: () => { revision++; controller?.abort(); controller = null; set(initial()); },
  send: async () => {
    const { draft, mode, turns, busy } = get();
    const owner = useAuthStore.getState().user?.id;
    const prompt = draft.trim();
    if (!owner || busy || !prompt || prompt.length > 4000) return;
    if (turns.length >= 24) { set({ error: t('ruby.conversationFull') }); return; }
    const current = ++revision;
    controller = new AbortController();
    set({ busy: true, error: '' });
    try {
      const result = await api<{ reply: RubyReply }>('/ruby/study/', { method: 'POST', signal: controller.signal, body: JSON.stringify({ mode, language, prompt, history: studyHistory(turns, mode) }) });
      if (current !== revision || useAuthStore.getState().user?.id !== owner) return;
      set(state => ({ turns: [...state.turns, { id: crypto.randomUUID(), mode, prompt, reply: result.reply }], draft: state.draft === draft ? '' : state.draft }));
    } catch (error) {
      if (current !== revision || useAuthStore.getState().user?.id !== owner) return;
      const code = error instanceof ApiError && error.details && typeof error.details === 'object' && 'code' in error.details ? String(error.details.code) : '';
      set({ error: Object.hasOwn(errors, code) ? t(errors[code]) : error instanceof Error ? error.message : t('ruby.unavailable') });
    } finally { if (current === revision) { controller = null; set({ busy: false }); } }
  },
  save: id => {
    if (!useAuthStore.getState().user) return null;
    const turn = get().turns.find(turn => turn.id === id);
    if (!turn) return null;
    const pad = useNorPadStore.getState();
    if (turn.noteId && pad.notes.some(note => note.id === turn.noteId)) return turn.noteId;
    flushPendingEditor();
    pad.createNote(null);
    const noteId = useNorPadStore.getState().activeNoteId!;
    pad.updateNote(noteId, { title: turn.reply.title, content: replyDocument(turn.reply) });
    set(state => ({ turns: state.turns.map(item => item.id === id ? { ...item, noteId } : item) }));
    return noteId;
  },
}));

useAuthStore.subscribe((state, previous) => {
  if (state.user?.id !== previous.user?.id) useRubyStore.getState().clear();
});

export function hasUnsavedRubyWork() {
  const state = useRubyStore.getState();
  return state.busy || !!state.draft.trim() || state.turns.some(turn => !turn.noteId);
}
