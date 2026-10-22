import { t } from '@/i18n';
import React, { useState, useRef } from 'react';
import { useBackLayer } from '@/lib/useBackLayer';
import {
  Plus,
  Trash2,
  FileText,
  ChevronDown,
  ChevronRight,
  Folder,
  Pencil,
  Check,
  X,
  MoreHorizontal,
} from 'lucide-react';
import { useNorPadStore, type Note, type Notebook } from '@/store/useNorPadStore';
import { relativeTime } from './utils';

// ─── Note Row ────────────────────────────────────────────────────────────────

interface NoteRowProps {
  note:     Note;
  isActive: boolean;
  onSelect: () => void;
  onDelete: (e: React.MouseEvent) => void;
}

const NoteRow: React.FC<NoteRowProps> = ({ note, isActive, onSelect, onDelete }) => (
  <div className={`group relative flex items-center rounded-lg transition-colors duration-200 ${isActive ? 'bg-accent-muted' : 'hover:bg-accent-muted'}`}>
    {isActive && <span aria-hidden="true" className="absolute left-0 top-3 bottom-3 w-0.5 rounded-full bg-accent shadow-[0_0_10px_var(--accent-glow)]" />}
    <button onClick={onSelect} aria-current={isActive ? 'page' : undefined} className="flex min-w-0 flex-1 items-start gap-2.5 rounded-lg py-3 pl-4 pr-1 text-left outline-none focus-visible:ring-1 ring-accent">
      <FileText size={14} strokeWidth={1.5} className={`mt-0.5 shrink-0 ${isActive ? 'text-accent-soft' : 'text-zinc-600 group-hover:text-accent-soft'}`} />
      <span className="min-w-0 flex-1"><span className={`block truncate text-sm font-medium md:text-[12px] ${isActive ? 'text-zinc-200' : 'text-zinc-400 group-hover:text-zinc-200'}`}>{note.title || t("Untitled")}</span><span className="mt-1 block text-[10px] tabular-nums text-zinc-600">{relativeTime(note.updatedAt)}</span></span>
    </button>
    <button onClick={onDelete} aria-label={t('deleteNamedNote', { name: note.title || t('untitled note') })} title={t("Delete note")} className="mr-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-zinc-500 opacity-50 transition-all hover:bg-red-400/10 hover:text-red-400 focus-visible:opacity-100 focus-visible:outline focus-visible:outline-1 focus-visible:outline-accent-soft sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100"><Trash2 size={12} /></button>
  </div>
);
// ─── Notebook Section ─────────────────────────────────────────────────────────

interface NotebookSectionProps {
  notebook:         Notebook;
  notes:            Note[];
  isOpen:           boolean;
  activeNoteId:     string | null;
  onToggle:         () => void;
  onAddNote:        () => void;
  onSelect:         (noteId: string) => void;
  onDelete:         (noteId: string) => void;
  onRename:         (newTitle: string) => void;
  onDeleteNotebook: () => void;
}

const NotebookSection: React.FC<NotebookSectionProps> = ({
  notebook,
  notes,
  isOpen,
  activeNoteId,
  onToggle,
  onAddNote,
  onSelect,
  onDelete,
  onRename,
  onDeleteNotebook,
}) => {
  const [isRenaming, setIsRenaming]   = useState(false);
  const [actionsOpen, setActionsOpen] = useState(false);
  useBackLayer(isRenaming, () => setIsRenaming(false), 40);
  useBackLayer(actionsOpen, () => setActionsOpen(false), 50);
  const [renameVal,  setRenameVal]    = useState(notebook.title);
  const renameInputRef = useRef<HTMLInputElement>(null);

  const commitRename = () => {
    const trimmed = renameVal.trim();
    if (trimmed) onRename(trimmed);
    setIsRenaming(false);
  };

  const startRename = (e: React.MouseEvent) => {
    e.stopPropagation();
    setRenameVal(notebook.title);
    setIsRenaming(true);
    requestAnimationFrame(() => renameInputRef.current?.select());
  };

  return (
    <div className="mb-1">
      {/* ── Notebook header row ── */}
      <div
        className="group flex items-center gap-1.5 px-2 py-2.5 rounded-lg hover:bg-accent-muted transition-colors duration-150"

      >
        {/* Chevron */}
        <button onClick={onToggle} aria-expanded={isOpen} aria-label={t('toggleNotebook', { name: notebook.title })} className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-zinc-500 focus-visible:outline focus-visible:outline-1 focus-visible:outline-accent-soft">
          {isOpen
            ? <ChevronDown  size={13} strokeWidth={2} />
            : <ChevronRight size={13} strokeWidth={2} />
          }
        </button>

        {/* Notebook icon */}
        <Folder size={13} strokeWidth={1.8} className="flex-shrink-0 text-zinc-500" />

        {/* Title or inline rename input */}
        {isRenaming ? (
          <input
            ref={renameInputRef}
            value={renameVal}
            autoFocus
            onChange={(e) => setRenameVal(e.target.value)}
            onBlur={commitRename}
            onKeyDown={(e) => {
              if (e.key === 'Enter')  { e.preventDefault(); commitRename(); }
              if (e.key === 'Escape') { e.preventDefault(); setIsRenaming(false); }
            }}
            onClick={(e) => e.stopPropagation()}
            className="flex-1 min-w-0 bg-zinc-800 border border-accent rounded px-1.5 text-[12px] text-zinc-200 outline-none"
          />
        ) : (
          <button onClick={onToggle} aria-expanded={isOpen} className="flex-1 min-w-0 text-left text-[12px] font-medium text-zinc-300 truncate rounded focus-visible:outline focus-visible:outline-1 focus-visible:outline-accent-soft">
            {notebook.title}
          </button>
        )}

        {/* Note count */}
        {!isRenaming && (
          <span className="flex-shrink-0 text-[10px] text-zinc-700 tabular-nums">
            {notes.length}
          </span>
        )}

        {/* Action buttons — visible on hover */}
        {!isRenaming && (
          <div className="hidden shrink-0 items-center gap-0.5 opacity-0 transition-opacity duration-150 md:flex md:group-hover:opacity-100 md:group-focus-within:opacity-100">
            <button
              onClick={(e) => { e.stopPropagation(); onAddNote(); }}
              title={t("New note in this notebook")}
              className="w-5 h-5 flex items-center justify-center rounded text-zinc-600 hover:text-accent hover:bg-accent-muted transition-colors duration-100"
            >
              <Plus size={12} strokeWidth={2.5} />
            </button>
            <button
              onClick={startRename}
              title={t("Rename notebook")}
              className="w-5 h-5 flex items-center justify-center rounded text-zinc-600 hover:text-zinc-400 hover:bg-white/[0.06] transition-colors duration-100"
            >
              <Pencil size={11} strokeWidth={2} />
            </button>
            <button
              onClick={(e) => { e.stopPropagation(); onDeleteNotebook(); }}
              title={t("Delete notebook (moves notes to Unfiled)")}
              className="w-5 h-5 flex items-center justify-center rounded text-zinc-700 hover:text-red-400 hover:bg-red-400/10 transition-colors duration-100"
            >
              <Trash2 size={11} strokeWidth={2} />
            </button>
          </div>
        )}

        {!isRenaming && <details name="notebook-actions" open={actionsOpen} onToggle={event => setActionsOpen(event.currentTarget.open)} className="relative shrink-0 md:hidden"
          onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false; }}
          onKeyDown={event => { if (event.key === 'Escape') { event.preventDefault(); setActionsOpen(false); event.currentTarget.querySelector('summary')?.focus(); } }}>
          <summary aria-label={t('notebookActions', { name: notebook.title })} className="flex h-11 w-11 cursor-pointer list-none items-center justify-center rounded-lg text-zinc-400 hover:bg-white/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-soft [&::-webkit-details-marker]:hidden"><MoreHorizontal size={19} /></summary>
          <div className="absolute right-0 top-full z-40 mt-1 w-56 rounded-xl border border-white/10 bg-[#19191e] p-1 shadow-xl">
            <button type="button" onClick={event => { event.currentTarget.closest('details')?.removeAttribute('open'); onAddNote(); }} className="flex min-h-11 w-full items-center gap-3 rounded-lg px-3 py-3 text-left text-sm text-zinc-200 hover:bg-white/5"><Plus size={16} className="shrink-0" />{t('New note in this notebook')}</button>
            <button type="button" onClick={event => { event.currentTarget.closest('details')?.removeAttribute('open'); startRename(event); }} className="flex min-h-11 w-full items-center gap-3 rounded-lg px-3 py-3 text-left text-sm text-zinc-200 hover:bg-white/5"><Pencil size={16} className="shrink-0" />{t('Rename notebook')}</button>
            <button type="button" onClick={event => { event.currentTarget.closest('details')?.removeAttribute('open'); onDeleteNotebook(); }} className="flex min-h-11 w-full items-center gap-3 rounded-lg px-3 py-3 text-left text-sm text-red-300 hover:bg-red-400/10"><Trash2 size={16} className="shrink-0" />{t('Delete notebook (moves notes to Unfiled)')}</button>
          </div>
        </details>}

        {/* Rename confirm/cancel */}
        {isRenaming && (
          <div className="flex-shrink-0 flex items-center gap-0.5">
            <button
              aria-label={t("Confirm notebook name")} onMouseDown={(e) => e.preventDefault()} onClick={commitRename}
              className="w-5 h-5 flex items-center justify-center rounded text-emerald-500 hover:bg-emerald-500/10"
            >
              <Check size={11} strokeWidth={2.5} />
            </button>
            <button
              aria-label={t("Cancel rename")} onMouseDown={(e) => e.preventDefault()} onClick={() => setIsRenaming(false)}
              className="w-5 h-5 flex items-center justify-center rounded text-zinc-600 hover:bg-white/[0.06]"
            >
              <X size={11} strokeWidth={2} />
            </button>
          </div>
        )}
      </div>

      {/* ── Note rows (collapsible) ── */}
      {isOpen && (
        <div className="space-y-0.5 ml-5 border-l border-white/[0.055] pl-2 mt-1 mb-3">
          {notes.length === 0 ? (
            <p className="pl-9 text-[11px] text-zinc-700 py-1.5 italic">
              {t("No notes yet")}
            </p>
          ) : (
            notes.map((note) => (
              <NoteRow
                key={note.id}
                note={note}
                isActive={note.id === activeNoteId}
                onSelect={() => onSelect(note.id)}
                onDelete={(e) => { e.stopPropagation(); onDelete(note.id); }}
              />
            ))
          )}
        </div>
      )}
    </div>
  );
};

// ─── New Notebook Input ───────────────────────────────────────────────────────

interface NewNotebookInputProps {
  onCommit: (title: string) => void;
  onCancel: () => void;
}

const NewNotebookInput: React.FC<NewNotebookInputProps> = ({ onCommit, onCancel }) => {
  const [value, setValue] = useState('');

  const commit = () => {
    const trimmed = value.trim();
    if (trimmed) onCommit(trimmed);
    else onCancel();
  };

  return (
    <div className="flex items-center gap-1 px-2 py-1.5">
      <Folder size={13} strokeWidth={1.8} className="flex-shrink-0 text-accent" />
      <input
        autoFocus
        value={value}
        placeholder={t("Notebook name…")}
        onChange={(e) => setValue(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter')  { e.preventDefault(); commit(); }
          if (e.key === 'Escape') { e.preventDefault(); onCancel(); }
        }}
        className="min-w-0 flex-1 bg-zinc-800 border border-accent rounded px-2 py-0.5 text-[12px] text-zinc-200 placeholder:text-zinc-600 outline-none"
      />
    </div>
  );
};

// ─── Notes List ──────────────────────────────────────────────────────────────

const NotesList: React.FC<{ onOpenNote?: () => void; onClose?: () => void }> = ({ onOpenNote, onClose }) => {
  const {
    notebooks, notes, activeNoteId, activeNotebookId,
    createNotebook, renameNotebook,
    createNote, deleteNote, setActiveNote,
    deleteNotebook, setActiveNotebook,
  } = useNorPadStore();
  const openNote = (id: string) => { setActiveNote(id); onOpenNote?.(); };
  const newNote = (notebookId?: string | null) => { createNote(notebookId); onOpenNote?.(); };

  // Closed-notebook tracking — notebooks not in this set are OPEN by default
  const [closedNotebooks, setClosedNotebooks] = useState<Set<string>>(new Set());
  // Inline new-notebook creation mode
  const [isCreatingNotebook, setIsCreatingNotebook] = useState(false);
  useBackLayer(isCreatingNotebook, () => setIsCreatingNotebook(false), 30);

  const toggleNotebook = (id: string) => {
    setClosedNotebooks((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  // Notes sorted newest-first, partitioned by notebook
  const notesForNotebook = (notebookId: string) =>
    notes
      .filter((n) => n.notebookId === notebookId)
      .sort((a, b) => b.updatedAt - a.updatedAt);

  const unfiledNotes = notes
    .filter((n) => !notebooks.some(book => book.id === n.notebookId))
    .sort((a, b) => b.updatedAt - a.updatedAt);

  const totalCount = notes.length;

  return (
    <div className="flex flex-col h-full w-full bg-[#0d0d10] border-r border-white/[0.06]">

      <div className="flex items-center justify-between px-4 pt-4 md:px-5 md:pt-7"><div><p className="hidden text-[9px] uppercase tracking-[0.28em] text-accent-soft md:block">{t("Your personal library")}</p><h2 className="text-xl font-medium tracking-tight text-zinc-200 md:mt-2">NorPad<span className="text-accent-soft">.</span></h2></div>{onClose && <button type="button" onClick={onClose} aria-label={t('Hide notes list')} className="flex h-11 w-11 items-center justify-center rounded-xl text-zinc-400 hover:bg-accent-muted md:hidden"><X size={20} /></button>}</div>{/* ── Header ── */}
      <div className="flex items-center justify-between px-4 pt-3 pb-3 flex-shrink-0 md:px-5 md:pt-7 md:pb-5">
        <span className="text-[10px] font-semibold text-zinc-500 uppercase tracking-widest select-none">
          {totalCount > 0 ? t('noteCount', { count: totalCount }) : t("Notebooks")}
        </span>
        <button
          onClick={() => setIsCreatingNotebook(true)}
          title={t("New notebook")}
          className={[
            'flex items-center gap-1 px-2 h-6 rounded-lg text-[11px] font-medium',
            'bg-accent-muted border border-accent text-accent-soft',
            'hover:brightness-125',
            'transition-all duration-150 active:scale-95',
          ].join(' ')}
        >
          <Plus size={12} strokeWidth={2.5} />
          {t("Notebook")}
        </button>
      </div>

      {/* ── List ── */}
      <div className="min-h-0 flex-1 overflow-y-auto scrollbar-thin px-3 py-2 space-y-0.5">

        {/* New notebook inline input */}
        {isCreatingNotebook && (
          <NewNotebookInput
            onCommit={(title) => {
              createNotebook(title);
              setIsCreatingNotebook(false);
            }}
            onCancel={() => setIsCreatingNotebook(false)}
          />
        )}

        {/* No notebooks — prompt to create */}
        {notebooks.length === 0 && !isCreatingNotebook && (
          <div className="flex flex-col items-center justify-center h-32 gap-1.5 px-4">
            <p className="text-[11px] text-zinc-600 text-center leading-relaxed">
              {t("No notebooks yet.")}
            </p>
            <p className="text-[11px] text-center">
              <span className="text-accent">✦</span>
              <span className="text-zinc-600"> {t("Hit \"+ Notebook\" to begin.")}</span>
            </p>
          </div>
        )}

        {/* Notebook accordion sections */}
        {notebooks.map((notebook) => (
          <NotebookSection
            key={notebook.id}
            notebook={notebook}
            notes={notesForNotebook(notebook.id)}
            isOpen={!closedNotebooks.has(notebook.id)}
            activeNoteId={activeNoteId}
            onToggle={() => {
              setActiveNotebook(notebook.id);
              toggleNotebook(notebook.id);
            }}
            onAddNote={() => newNote(notebook.id)}
            onSelect={(noteId) => openNote(noteId)}
            onDelete={(noteId) => deleteNote(noteId)}
            onRename={(title) => renameNotebook(notebook.id, title)}
            onDeleteNotebook={() => deleteNotebook(notebook.id)}
          />
        ))}

        {/* Unfiled section */}
        <div className="mt-2 border-t border-white/[0.05] pt-2">
          <button
            type="button"
            onClick={() => setActiveNotebook(null)}
            aria-pressed={activeNotebookId === null}
            title={t("Create new notes in Unfiled")}
            className={`mb-1 flex w-full items-center gap-1.5 rounded-lg px-2 py-1 text-left transition-colors duration-200 ${
              activeNotebookId === null
                ? 'bg-[color-mix(in_srgb,var(--accent)_9%,transparent)]'
                : 'hover:bg-white/[0.04]'
            }`}
          >
              <FileText size={13} strokeWidth={1.8} className="text-zinc-700" />
              <span className="text-[11px] font-semibold text-zinc-600 uppercase tracking-wider">
                {t("Unfiled")}
              </span>
              <span className="text-[10px] text-zinc-700 ml-auto tabular-nums">
                {unfiledNotes.length}
              </span>
          </button>
          {unfiledNotes.length > 0 && (
            <div className="space-y-0.5">
              {unfiledNotes.map((note) => (
                <NoteRow
                  key={note.id}
                  note={note}
                  isActive={note.id === activeNoteId}
                  onSelect={() => openNote(note.id)}
                  onDelete={(e) => { e.stopPropagation(); deleteNote(note.id); }}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* ── Footer: quick new note ── */}
      <div className="flex-shrink-0 px-3 py-3 border-t border-white/[0.06]">
        <button
          onClick={() => newNote()}
          className={[
            'w-full flex items-center justify-center gap-1.5 py-2 rounded-xl',
            'text-[12px] font-medium',
            'bg-accent-muted border border-accent text-accent-soft',
            'hover:opacity-90 active:scale-[0.98] transition-all duration-150',
          ].join(' ')}
        >
          <Plus size={13} strokeWidth={2.5} />
          {t("New Note")}
        </button>
      </div>
    </div>
  );
};

export default NotesList;



