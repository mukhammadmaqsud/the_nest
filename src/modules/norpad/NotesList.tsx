import { memo, useId, useMemo, useState, type CSSProperties, type FormEvent } from 'react';
import { BookOpen, Check, ChevronDown, FilePlus2, FileText, HelpCircle, LoaderCircle, MoreHorizontal, NotebookPen, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { t } from '@/i18n';
import Modal from '@/components/ui/Modal';
import { useNorPadStore, type Note, type Notebook } from '@/store/useNorPadStore';
import { extractPlainText } from './utils';
import { notebookColor } from './appearance';
import EditorPopover from './EditorPopover';
import NoteActions from './NoteActions';
import TrashDialog from './TrashDialog';
import { moveToTrash } from './trash';

const PageRow = memo(function PageRow({ note, onOpenNote }: { note: Note; onOpenNote?: () => void }) {
  const active = useNorPadStore(state => state.activeNoteId === note.id);
  const select = useNorPadStore(state => state.setActiveNote);
  return <div className={`norpad-page-row ${active ? 'is-active' : ''}`}>
    <button type="button" className="norpad-page-open" title={note.title || t('Untitled')} aria-current={active ? 'page' : undefined} onClick={() => { select(note.id); onOpenNote?.(); }}>
      <FileText size={15} aria-hidden="true" /><span>{note.title || t('Untitled')}</span>
    </button><NoteActions note={note} onOpenNote={onOpenNote} />
  </div>;
});

function NotebookRow({ book, pages, expanded, onToggle, onNewPage, onRename, onDelete, onOpenNote }: {
  book: Notebook; pages: Note[]; expanded: boolean; onToggle: () => void; onNewPage: () => void; onRename: () => void; onDelete: () => void; onOpenNote?: () => void;
}) {
  const id = useId();
  return <section className={`norpad-notebook ${expanded ? 'is-open' : ''}`} style={{ '--book-color': notebookColor(book.id) } as CSSProperties}>
    <div className="norpad-notebook-heading">
      <button type="button" className="norpad-notebook-open" aria-controls={id} aria-expanded={expanded} aria-label={t('toggleNotebook', { name: book.title })} title={book.title} onClick={onToggle}>
        <ChevronDown size={12} className="norpad-notebook-chevron" aria-hidden="true" /><span className="norpad-tree-icon"><NotebookPen size={14} aria-hidden="true" /></span><strong>{book.title}</strong><small>{pages.length}</small>
      </button>
      <div className="norpad-row-tools"><EditorPopover label={t('notebookActions', { name: book.title })} icon={<MoreHorizontal size={16} />}>
        <button className="norpad-menu-item" onClick={onNewPage}><FilePlus2 size={17} />{t('norpad.newPage')}</button>
        <button className="norpad-menu-item" onClick={onRename}><Pencil size={17} />{t('Rename notebook')}</button>
        <button className="norpad-menu-item is-danger" onClick={onDelete}><Trash2 size={17} />{t('norpad.trashNotebook')}</button>
      </EditorPopover><button type="button" className="norpad-tool" aria-label={t('norpad.addPageTo', { name: book.title })} title={t('norpad.newPage')} onClick={onNewPage}><Plus size={16} /></button></div>
    </div>
    <div id={id} className="norpad-notebook-fold" aria-hidden={!expanded} inert={!expanded}><div><div className="norpad-notebook-pages">
      {pages.map(note => <PageRow key={note.id} note={note} onOpenNote={onOpenNote} />)}
      {!pages.length && <button type="button" className="norpad-add-page" onClick={onNewPage}><Plus size={14} />{t('norpad.newPage')}</button>}
    </div></div></div>
  </section>;
}

export default function NotesList({ onOpenNote, onClose }: { onOpenNote?: () => void; onClose?: () => void }) {
  const { notebooks, notes, activeNotebookId, createNotebook, renameNotebook, createNote, setActiveNotebook, addGuide } = useNorPadStore();
  const [openBooks, setOpenBooks] = useState<Set<string>>(() => new Set());
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<Notebook | 'new' | null>(null);
  const [title, setTitle] = useState('');
  const [removing, setRemoving] = useState<Notebook | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [trash, setTrash] = useState(false);
  const search = query.trim().toLocaleLowerCase();
  const grouped = useMemo(() => {
    const groups = new Map<string | null, Note[]>();
    const ids = new Set(notebooks.map(book => book.id));
    for (const note of [...notes].sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id))) {
      const key = note.notebookId && ids.has(note.notebookId) ? note.notebookId : null;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(note);
    }
    return groups;
  }, [notes, notebooks]);
  const matches = (note: Note) => !search || `${note.title} ${extractPlainText(note.content)}`.toLocaleLowerCase().includes(search);
  const books = notebooks.map(book => ({ book, pages: (grouped.get(book.id) ?? []).filter(note => book.title.toLocaleLowerCase().includes(search) || matches(note)) })).filter(({ book, pages }) => !search || book.title.toLocaleLowerCase().includes(search) || pages.length);
  const unfiled = (grouped.get(null) ?? []).filter(matches);
  const expand = (id: string) => setOpenBooks(previous => new Set([...previous, id]));
  const newPage = (id?: string | null) => { if (id) expand(id); else if (id === undefined && activeNotebookId) expand(activeNotebookId); setQuery(''); createNote(id); onOpenNote?.(); };
  const editNotebook = (book: Notebook | 'new') => { setTitle(book === 'new' ? '' : book.title); setEditing(book); };
  const saveNotebook = (event: FormEvent) => {
    event.preventDefault(); if (!title.trim()) return;
    if (editing === 'new') { createNotebook(title.trim()); expand(useNorPadStore.getState().activeNotebookId!); }
    else if (editing) renameNotebook(editing.id, title.trim());
    setEditing(null); setQuery('');
  };
  const removeNotebook = async () => {
    if (!removing || busy) return;
    setBusy(true); setError('');
    try { await moveToTrash('NOTEBOOK', removing.id); setRemoving(null); }
    catch (failure) { setError(failure instanceof Error ? failure.message : t('norpad.trashError')); }
    finally { setBusy(false); }
  };
  return <div className="norpad-library">
    <header className="norpad-library-header"><div className="norpad-library-brand"><span className="norpad-library-logo"><NotebookPen size={18} /></span><h1>NorPad<span>.</span></h1></div>{onClose && <button type="button" className="norpad-tool norpad-library-close" aria-label={t('Hide notes list')} onClick={onClose}><X size={17} /></button>}</header>
    <div className="norpad-library-controls"><div className="norpad-library-create"><button type="button" className="app-button app-button-primary" onClick={() => newPage()}><FilePlus2 size={15} />{t('norpad.newPage')}</button><button type="button" className="app-button app-button-secondary" onClick={() => editNotebook('new')}><Plus size={15} />{t('norpad.notebook')}</button></div>
      <label className="norpad-library-search"><Search size={15} aria-hidden="true" /><input type="search" aria-label={t('norpad.search')} placeholder={t('norpad.search')} value={query} onChange={event => setQuery(event.target.value)} maxLength={120} />{query && <button type="button" onClick={() => setQuery('')} aria-label={t('chat.clearSearch')}><X size={15} /></button>}</label>
    </div>
    <div className="norpad-library-scroll"><h2 className="norpad-library-label"><BookOpen size={13} />{t('Notebooks')}<span>{notebooks.length}</span></h2>
      {books.map(({ book, pages }) => <NotebookRow key={book.id} book={book} pages={pages} expanded={!!search || openBooks.has(book.id)} onToggle={() => {
        setOpenBooks(previous => { const next = new Set(previous); if (next.has(book.id)) next.delete(book.id); else next.add(book.id); return next; });
        setActiveNotebook(openBooks.has(book.id) ? null : book.id);
      }} onNewPage={() => newPage(book.id)} onRename={() => editNotebook(book)} onDelete={() => { setError(''); setRemoving(book); }} onOpenNote={onOpenNote} />)}
      {unfiled.length > 0 && <section className="norpad-unfiled"><h2 className="norpad-library-label"><FileText size={13} />{t('norpad.unfiled')}<span>{unfiled.length}</span><button type="button" className="norpad-tool" aria-label={t('Create new notes in Unfiled')} onClick={() => newPage(null)}><Plus size={15} /></button></h2>{unfiled.map(note => <PageRow key={note.id} note={note} onOpenNote={onOpenNote} />)}</section>}
      {!books.length && !unfiled.length && <div className="norpad-library-empty">{search ? <Search size={26} /> : <BookOpen size={28} />}<h2>{t(search ? 'norpad.noResults' : 'norpad.firstNotebook')}</h2>{!search && <button type="button" className="app-button app-button-secondary" onClick={() => editNotebook('new')}><Plus size={15} />{t('norpad.newNotebook')}</button>}</div>}
    </div>
    <footer className="norpad-library-footer"><button type="button" className="norpad-trash-link" onClick={() => setTrash(true)}><Trash2 size={16} /><span>{t('norpad.trash')}</span></button><button type="button" className="norpad-tool" aria-label={t('norpad.guide')} title={t('norpad.guide')} onClick={() => { addGuide(); expand('norpad-guide-v1'); onOpenNote?.(); }}><HelpCircle size={16} /></button></footer>
    {trash && <TrashDialog onClose={() => setTrash(false)} />}
    {editing && <Modal compact title={t(editing === 'new' ? 'norpad.newNotebook' : 'Rename notebook')} onClose={() => setEditing(null)}><form onSubmit={saveNotebook}><label className="block text-xs text-zinc-400">{t('Notebook name…')}<input data-autofocus required maxLength={100} value={title} onChange={event => setTitle(event.target.value)} className="norpad-name-input" /></label><div className="mt-5 flex justify-end gap-2"><button type="button" className="app-button app-button-secondary" onClick={() => setEditing(null)}>{t('Cancel')}</button><button className="app-button app-button-primary" disabled={!title.trim()}><Check size={16} />{t('Save')}</button></div></form></Modal>}
    {removing && <Modal compact title={t('norpad.trashNotebook')} onClose={() => setRemoving(null)}><p className="break-words text-sm font-medium">{removing.title}</p><p className="mt-2 text-sm leading-6 text-zinc-400">{t('norpad.trashNotebookHint')}</p>{error && <p role="alert" className="mt-3 text-xs text-rose-300">{error}</p>}<div className="mt-5 flex justify-end gap-2"><button disabled={busy} className="app-button app-button-secondary" onClick={() => setRemoving(null)}>{t('Cancel')}</button><button disabled={busy} className="app-button bg-red-500/15 text-red-300" onClick={() => { void removeNotebook(); }}>{busy && <LoaderCircle size={15} className="motion-safe:animate-spin" />}{t('norpad.moveToTrash')}</button></div></Modal>}
  </div>;
}
