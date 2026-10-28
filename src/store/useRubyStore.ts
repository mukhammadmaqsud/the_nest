import { create } from 'zustand';
import { api, ApiError } from '@/lib/api';
import { language, t, type TranslationKey } from '@/i18n';
import { useAuthStore } from './useAuthStore';
import { useNorPadStore } from './useNorPadStore';
import { flushPendingEditor } from '@/lib/workspaceFlush';
import { normalizeMode, replyDocument, type RubyMode, type RubyTurn, type RubyConversation, type RubyConversationDetail, type RubyPending } from '@/modules/ruby/ruby';

interface RubyState {
  personalKey: string; setPersonalKey: (key: string) => void;
  draft: string; mode: RubyMode; turns: RubyTurn[]; busy: boolean; sending: boolean; loading: boolean; error: string;
  conversationId: string | null; title: string; pending: RubyPending | null; animatedId: string | null;
  conversations: RubyConversation[]; next: string | null; historyBusy: boolean; historyError: string; initialized: boolean;
  setDraft: (draft: string) => void; setMode: (mode: RubyMode) => void;
  initialize: () => Promise<void>; refresh: (cursor?: string) => Promise<void>; open: (id: string, quiet?: boolean) => Promise<void>;
  setPinned: (id: string, pinned: boolean) => Promise<void>;
  rename: (id: string, title: string) => Promise<void>; remove: (id: string) => Promise<void>;
  send: () => Promise<void>; clear: () => void; save: (id: string) => string | null; finishReveal: (id: string) => void;
}
const empty = () => ({ draft: '', mode: 'general' as RubyMode, turns: [] as RubyTurn[], busy: false, sending: false, loading: false, error: '', conversationId: null as string | null, title: '', pending: null as RubyPending | null, animatedId: null as string | null });
const initial = () => ({ ...empty(), personalKey: '', conversations: [] as RubyConversation[], next: null as string | null, historyBusy: false, historyError: '', initialized: false });
let controller: AbortController | null = null;
let selection = 0, accountGeneration = 0, listRevision = 0, readRevision = 0;
const drafts = new Map<string, { draft: string; mode: RubyMode }>();
const exports = new Map<string, string>();
const errors: Record<string, TranslationKey> = {
  ruby_not_configured: 'ruby.notConfigured', ruby_limit: 'ruby.limit', ruby_busy: 'ruby.providerBusy',
  ruby_rate_limit: 'ruby.rateLimit', ruby_global_limit: 'ruby.globalLimit',
  ruby_personal_key_invalid: 'ruby.personalKeyInvalid',
  ruby_blocked: 'ruby.blocked', ruby_invalid_response: 'ruby.invalidResponse', ruby_unavailable: 'ruby.unavailable',
  ruby_conversation_full: 'ruby.conversationFull', ruby_in_progress: 'ruby.inProgress', ruby_history_missing: 'ruby.historyMissing', ruby_request_changed: 'error.conflict',
};
function message(error: unknown) {
  const code = error instanceof ApiError && error.details && typeof error.details === 'object' && 'code' in error.details ? String(error.details.code) : '';
  return Object.hasOwn(errors, code) ? t(errors[code]) : error instanceof Error ? error.message : t('ruby.unavailable');
}
function remember(owner: string, id: string | null) {
  try { if (id) localStorage.setItem(`anordesk-ruby-active-${owner}`, id); else localStorage.removeItem(`anordesk-ruby-active-${owner}`); } catch { /* Conversations live on the server. */ }
}
function remembered(owner: string) { try { return localStorage.getItem(`anordesk-ruby-active-${owner}`); } catch { return null; } }
const currentAccount = (owner: string | undefined, generation: number) => !!owner && generation === accountGeneration && useAuthStore.getState().user?.id === owner;

export const useRubyStore = create<RubyState>((set, get) => {
  const receive = (value: RubyConversationDetail, animate = false) => {
    value = { ...value, turns: value.turns.map(turn => ({ ...turn, mode: normalizeMode(turn.mode) })), pending: value.pending ? { ...value.pending, mode: normalizeMode(value.pending.mode) } : null };
    const previous = get();
    const latest = value.turns.at(-1);
    const fresh = animate && latest && !previous.turns.some(turn => turn.id === latest.id);
    const failed = value.pending?.status === 'FAILED' ? value.pending : null;
    set({ conversationId: value.id, title: value.title,
      turns: value.turns.map(turn => ({ ...turn, ...(exports.has(turn.id) ? { noteId: exports.get(turn.id) } : {}) })),
      pending: value.pending, busy: value.pending?.status === 'PENDING', loading: false,
      animatedId: fresh ? latest.id : previous.animatedId,
      draft: previous.draft || (failed ? failed.prompt : ''), mode: failed?.mode ?? previous.mode,
      error: failed ? t(errors[failed.errorCode] ?? 'ruby.unavailable') : '',
    });
    if (value.turns.length) drafts.delete(value.id);
  };
  const stash = () => { const state = get(); drafts.set(state.conversationId ?? 'new', { draft: state.draft, mode: state.mode }); };
  return {
    ...initial(), setDraft: draft => set({ draft }), setMode: mode => set({ mode: normalizeMode(mode), error: '' }),
    setPersonalKey: personalKey => { if (!get().sending) set({ personalKey, error: '' }); },
    finishReveal: id => { if (get().animatedId === id) set({ animatedId: null }); },
    initialize: async () => {
      const owner = useAuthStore.getState().user?.id;
      if (!owner || get().initialized) return;
      set({ initialized: true });
      const id = remembered(owner);
      await Promise.all([get().refresh(), id && !get().conversationId ? get().open(id) : Promise.resolve()]);
    },
    refresh: async cursor => {
      const owner = useAuthStore.getState().user?.id, generation = accountGeneration;
      if (!owner) return;
      const revision = ++listRevision;
      set({ historyBusy: true });
      try {
        const value = await api<{ items: RubyConversation[]; pinned?: RubyConversation[]; next: string | null }>(`/ruddy/conversations/${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''}`);
        if (currentAccount(owner, generation) && revision === listRevision) set(state => ({ conversations: [...new Map([...(cursor ? state.conversations : []), ...value.items, ...(value.pinned ?? [])].map(item => [item.id, item])).values()], next: value.next, historyError: '' }));
      } catch (error) { if (currentAccount(owner, generation) && revision === listRevision) set({ historyError: message(error) }); }
      finally { if (currentAccount(owner, generation) && revision === listRevision) set({ historyBusy: false }); }
    },
    open: async (id, quiet = false) => {
      const owner = useAuthStore.getState().user?.id, generation = accountGeneration;
      if (!owner || (quiet && get().conversationId !== id)) return;
      if (!quiet) {
        if (get().sending) return;
        stash(); selection++; controller?.abort(); controller = null;
        set({ ...empty(), conversationId: id, loading: true, ...drafts.get(id) });
        remember(owner, id);
      }
      const revision = selection;
      const reading = ++readRevision;
      try {
        const value = await api<RubyConversationDetail>(`/ruddy/conversations/${encodeURIComponent(id)}/`);
        if (currentAccount(owner, generation) && revision === selection && reading === readRevision && get().conversationId === id) {
          if (!quiet && !drafts.has(id)) set({ mode: normalizeMode(value.pending?.mode ?? value.turns.at(-1)?.mode ?? 'general') });
          receive(value, quiet);
        }
      } catch (error) {
        if (!currentAccount(owner, generation) || revision !== selection || reading !== readRevision) return;
        if (error instanceof ApiError && error.status === 404) { remember(owner, null); set({ ...empty(), error: t('ruby.historyMissing') }); void get().refresh(); }
        else set({ loading: false, error: message(error) });
      }
    },
    clear: () => {
      drafts.delete(get().conversationId ?? 'new'); selection++; controller?.abort(); controller = null;
      const owner = useAuthStore.getState().user?.id;
      if (owner) remember(owner, null);
      drafts.delete('new'); set(empty());
    },
    send: async () => {
      const state = get(), owner = useAuthStore.getState().user?.id, generation = accountGeneration;
      const { draft, mode } = state, prompt = draft.trim();
      if (!owner || state.busy || state.loading || !prompt || prompt.length > 4000) return;
      if (state.turns.length >= 100) { set({ error: t('ruby.conversationFull') }); return; }
      const id = state.conversationId ?? crypto.randomUUID();
      const requestId = state.pending?.prompt === prompt && state.pending.mode === mode ? state.pending.id : crypto.randomUUID();
      const revision = ++selection;
      controller = new AbortController();
      remember(owner, id); drafts.delete(id); drafts.delete('new');
      set({ conversationId: id, draft: '', busy: true, sending: true, error: '', animatedId: null, pending: { id: requestId, mode, prompt, status: 'PENDING', errorCode: '' } });
      try {
        const value = await api<{ conversation: RubyConversationDetail }>('/ruddy/study/', { method: 'POST', signal: controller.signal,
          ...(state.personalKey ? { headers: { 'X-Ruddy-API-Key': state.personalKey } } : {}),
          body: JSON.stringify({ mode, language, prompt, conversationId: id, requestId }) });
        if (currentAccount(owner, generation) && revision === selection) receive(value.conversation, true);
      } catch (error) {
        if (!currentAccount(owner, generation) || revision !== selection) return;
        // A lost HTTP response may still have committed. Read it; never auto-retry generation.
        try {
          const saved = await api<RubyConversationDetail>(`/ruddy/conversations/${id}/`);
          if (!currentAccount(owner, generation) || revision !== selection) return;
          receive(saved, true);
          if (!saved.turns.some(turn => turn.id === requestId) && saved.pending?.status !== 'PENDING') set({ draft, error: message(error), busy: false });
        } catch {
          if (currentAccount(owner, generation) && revision === selection) set({ draft, busy: false, error: message(error), pending: { id: requestId, mode, prompt, status: 'FAILED', errorCode: '' } });
        }
      } finally {
        if (currentAccount(owner, generation) && revision === selection) { controller = null; set({ sending: false }); }
        if (currentAccount(owner, generation)) void get().refresh();
      }
    },
    setPinned: async (id, pinned) => {
      const owner = useAuthStore.getState().user?.id, generation = accountGeneration;
      await api<RubyConversationDetail>(`/ruddy/conversations/${id}/`, { method: 'PATCH', body: JSON.stringify({ pinned }) });
      if (currentAccount(owner, generation)) await get().refresh();
    },
    rename: async (id, title) => {
      const owner = useAuthStore.getState().user?.id, generation = accountGeneration;
      const value = await api<RubyConversationDetail>(`/ruddy/conversations/${id}/`, { method: 'PATCH', body: JSON.stringify({ title }) });
      if (!currentAccount(owner, generation)) return;
      if (get().conversationId === id) set({ title: value.title });
      await get().refresh();
    },
    remove: async id => {
      const owner = useAuthStore.getState().user?.id, generation = accountGeneration;
      await api(`/ruddy/conversations/${id}/`, { method: 'DELETE' });
      if (!currentAccount(owner, generation)) return;
      if (get().conversationId === id) get().clear();
      drafts.delete(id);
      await get().refresh();
    },
    save: id => {
      if (!useAuthStore.getState().user) return null;
      const turn = get().turns.find(turn => turn.id === id);
      if (!turn) return null;
      const pad = useNorPadStore.getState();
      if (turn.noteId && pad.notes.some(note => note.id === turn.noteId)) return turn.noteId;
      flushPendingEditor(); pad.createNote(null);
      const noteId = useNorPadStore.getState().activeNoteId!;
      pad.updateNote(noteId, { title: turn.reply.title || turn.prompt.slice(0, 120), content: replyDocument(turn.reply) });
      exports.set(id, noteId);
      set(state => ({ turns: state.turns.map(item => item.id === id ? { ...item, noteId } : item) }));
      return noteId;
    },
  };
});

useAuthStore.subscribe((state, previous) => {
  if (state.user?.id === previous.user?.id) return;
  selection++; accountGeneration++; controller?.abort(); controller = null;
  drafts.clear(); exports.clear(); useRubyStore.setState(initial());
});

export function hasUnsavedRubyWork() {
  const state = useRubyStore.getState();
  return state.sending || !!state.draft.trim() || [...drafts.values()].some(value => value.draft.trim());
}
