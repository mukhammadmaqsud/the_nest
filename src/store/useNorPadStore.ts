import { t } from '@/i18n';
import { isNotebookColor } from '@/lib/notebookColors';
import { create } from 'zustand';
import { inPageOrder } from '@/lib/noteOrder';
import { persist } from 'zustand/middleware';

// ─── Data Model ─────────────────────────────────────────────────────────────

export interface Notebook {
  id:        string;
  title:     string;
  createdAt: number;
  color?:    string;
}

export interface Note {
  id:          string;
  title:       string;
  /** Tiptap JSON string (Phase 2.5+) or legacy plain text (Phase 2). */
  content:     string;
  /** null = "Unfiled" — shown in a dedicated section. */
  notebookId:  string | null;
  createdAt:   number;
  updatedAt:   number;
  color?:      string;
}

export type NotePatch = Partial<Pick<Note, 'title' | 'content' | 'color'>>;

// ─── Factories ───────────────────────────────────────────────────────────────

function makeNotebook(title: string, color?: string): Notebook {
  return { id: crypto.randomUUID(), title, createdAt: Date.now(), ...(isNotebookColor(color) ? { color: color.toLowerCase() } : {}) };
}

function makeNote(notebookId: string | null): Note {
  const now = Date.now();
  return {
    id: crypto.randomUUID(),
    title: '',
    content: '',
    notebookId,
    createdAt: now,
    updatedAt: now,
  };
}

// ─── Persisted State Shape ───────────────────────────────────────────────────
// (functions are excluded from persistence automatically by Zustand)

interface NorPadState {
  onboardingVersion: number;
  notebooks:         Notebook[];
  notes:             Note[];
  activeNotebookId:  string | null;   // context for "new note" default target
  activeNoteId:      string | null;
  expandedNotebookIds: string[];
  setNotebookExpanded: (id: string, expanded: boolean) => void;

  // ── Notebook actions ──
  createNotebook:  (title?: string, color?: string) => void;
  updateNotebook:  (id: string, patch: Partial<Pick<Notebook, 'title' | 'color'>>) => void;
  deleteNotebook:  (id: string)                   => void;
  setActiveNotebook: (id: string | null)          => void;

  // ── Note actions ──
  createNote:    (notebookId?: string | null) => void;
  updateNote:    (id: string, patch: NotePatch)   => void;
  deleteNote:    (id: string)                     => void;
  setActiveNote: (id: string | null)              => void;
  moveNote: (id: string, notebookId: string | null) => void;
  duplicateNote: (id: string) => void;
  addGuide: () => void;
}

// ─── Migration helper (v0 → v1) ──────────────────────────────────────────────

type LegacyPersistedState = {
  notes?:           Array<Partial<Note>>;
  notebooks?:       Notebook[];
  activeNoteId?:    string | null;
  activeNotebookId?: string | null;
};

function migrateFromV0(old: LegacyPersistedState): Partial<NorPadState> {
  const legacyNotes = old.notes ?? [];

  if (legacyNotes.length === 0) {
    // Brand-new install — start clean
    return { onboardingVersion: 0, notebooks: [], notes: [], activeNoteId: null, activeNotebookId: null };
  }

  // Create a "My Notes" notebook to house all orphan notes
  const defaultNotebook = makeNotebook(t("My Notes"));
  // Back-date the notebook to the oldest note
  defaultNotebook.createdAt = legacyNotes.reduce(
    (min, n) => Math.min(min, n.createdAt ?? Date.now()),
    Date.now()
  );

  const migratedNotes: Note[] = legacyNotes.map((n) => ({
    id:         n.id         ?? crypto.randomUUID(),
    title:      n.title      ?? '',
    content:    n.content    ?? '',
    notebookId: n.notebookId ?? defaultNotebook.id, // keep if already set
    createdAt:  n.createdAt  ?? Date.now(),
    updatedAt:  n.updatedAt  ?? Date.now(),
  }));

  return {
    onboardingVersion: 0,
    notebooks:        [defaultNotebook],
    notes:            migratedNotes,
    activeNoteId:     old.activeNoteId ?? null,
    activeNotebookId: defaultNotebook.id,
  };
}

// ─── Store ───────────────────────────────────────────────────────────────────

export const useNorPadStore = create<NorPadState>()(
  persist(
    (set) => ({
      onboardingVersion: 0,
      notebooks:        [],
      notes:            [],
      activeNotebookId: null,
      activeNoteId:     null,
      expandedNotebookIds: [],
      setNotebookExpanded: (id, expanded) => set(state => {
        if (!state.notebooks.some(book => book.id === id) || state.expandedNotebookIds.includes(id) === expanded) return state;
        return { expandedNotebookIds: expanded ? [...state.expandedNotebookIds, id] : state.expandedNotebookIds.filter(value => value !== id) };
      }),

      addGuide: () => {
        set(state => {
          const existing = state.notebooks.find(item => item.id === 'norpad-guide-v1');
          if (existing) return {
            activeNotebookId: existing.id,
            activeNoteId: state.notes.find(note => note.notebookId === existing.id)?.id ?? null,
          };
          const notebook = { ...makeNotebook(t('guide.notebook')), id: 'norpad-guide-v1' };
          const pages = [
            { title: t('guide.welcome.title'), paragraphs: [t('guide.welcome.1'), t('guide.welcome.2'), t('guide.welcome.3')] },
            { title: t('guide.writing.title'), paragraphs: [t('guide.writing.1'), t('guide.writing.2'), t('guide.writing.3')] },
            { title: t('guide.ideas.title'), paragraphs: [t('guide.ideas.1'), t('guide.ideas.2')] },
          ].map(page => ({
            ...makeNote(notebook.id), title: page.title,
            content: JSON.stringify({ type: 'doc', content: page.paragraphs.map(text => ({ type: 'paragraph', content: [{ type: 'text', text }] })) }),
          }));
          return {
            notebooks: [...state.notebooks, notebook], notes: [...state.notes, ...pages],
            activeNotebookId: notebook.id, activeNoteId: pages[0].id,
          };
        });
      },

      // ── Notebook ─────────────────────────────────────────────────────────

      createNotebook: (title = t("New Notebook"), color) => {
        const notebook = makeNotebook(title, color);
        set((state) => ({
          notebooks:        [notebook, ...state.notebooks],
          activeNotebookId: notebook.id,
        }));
      },

      updateNotebook: (id, patch) => set(state => {
        if ((patch.title !== undefined && !patch.title.trim()) || (patch.color !== undefined && !isNotebookColor(patch.color))) return state;
        return { notebooks: state.notebooks.map(book => {
          if (book.id !== id) return book;
          const next = { ...book, title: patch.title?.trim() ?? book.title };
          if ('color' in patch) {
            if (patch.color === undefined) delete next.color;
            else next.color = patch.color.toLowerCase();
          }
          return next;
        }) };
      }),

      deleteNotebook: (id) => {
        // UI calls this only after the server has safely archived the complete notebook.
        set((state) => {
          const notes = state.notes.filter(n => n.notebookId !== id);
          const notebooks = state.notebooks.filter((nb) => nb.id !== id);
          const nextActiveNotebook =
            state.activeNotebookId === id
              ? null
              : state.activeNotebookId;
          return { notebooks, notes, expandedNotebookIds: state.expandedNotebookIds.filter(value => value !== id), activeNotebookId: nextActiveNotebook,
            activeNoteId: notes.some(note => note.id === state.activeNoteId) ? state.activeNoteId : null };
        });
      },

      setActiveNotebook: (id) => set({ activeNotebookId: id }),

      // ── Note ─────────────────────────────────────────────────────────────

      createNote: (notebookId) => {
        set((state) => {
          // An explicit notebook wins; otherwise create in the active sidebar context.
          const requestedId =
            notebookId !== undefined
              ? notebookId
              : state.activeNotebookId;
          const resolvedId =
            requestedId !== null && state.notebooks.some((n) => n.id === requestedId)
              ? requestedId
              : null;
          const note = makeNote(resolvedId);
          return {
            notes:            [note, ...state.notes],
            activeNoteId:     note.id,
            activeNotebookId: resolvedId,
          };
        });
      },

      updateNote: (id, patch) => {
        if (patch.color !== undefined && !isNotebookColor(patch.color)) return;
        set(state => ({ notes: state.notes.map(note => {
          if (note.id !== id) return note;
          const next = { ...note, ...patch, updatedAt: Date.now() };
          if ('color' in patch) {
            if (patch.color === undefined) delete next.color;
            else next.color = patch.color.toLowerCase();
          }
          return next;
        }) }));
      },

      moveNote: (id, notebookId) => set(state => {
        if (notebookId !== null && !state.notebooks.some(book => book.id === notebookId)) return state;
        return {
          notes: state.notes.map(note => note.id === id ? { ...note, notebookId, updatedAt: Date.now() } : note),
          activeNotebookId: state.activeNoteId === id ? notebookId : state.activeNotebookId,
        };
      }),

      duplicateNote: id => set(state => {
        const source = state.notes.find(note => note.id === id);
        if (!source) return state;
        const copy = { ...makeNote(source.notebookId), title: t('norpad.copyTitle', { title: source.title || t('Untitled') }), content: source.content, ...(source.color ? { color: source.color } : {}) };
        return { notes: [copy, ...state.notes], activeNoteId: copy.id, activeNotebookId: copy.notebookId };
      }),

      deleteNote: (id) => {
        set((state) => {
          const remaining = state.notes.filter((n) => n.id !== id);
          const wasActive  = state.activeNoteId === id;
          const nextActiveNote = wasActive
            ? inPageOrder(remaining)[0]
            : remaining.find((note) => note.id === state.activeNoteId);
          return {
            notes: remaining,
            activeNoteId: wasActive ? (nextActiveNote?.id ?? null) : state.activeNoteId,
            activeNotebookId: wasActive
              ? (nextActiveNote?.notebookId ?? null)
              : state.activeNotebookId,
          };
        });
      },

      setActiveNote: (id) => {
        set((state) => {
          const note = id ? state.notes.find((item) => item.id === id) : undefined;
          return {
            activeNoteId: id,
            activeNotebookId: note?.notebookId ?? null,
          };
        });
      },
    }),
    {
      name:    'anordesk-pad',
      version: 1,           // bumped from implicit 0 (Phase 2)
      migrate: (persistedState, fromVersion) => {
        if (fromVersion === 0) {
          return migrateFromV0(persistedState as LegacyPersistedState);
        }
        return persistedState as Partial<NorPadState>;
      },
    }
  )
);

