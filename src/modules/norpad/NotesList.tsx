import { memo, useMemo, useState, type CSSProperties, type FormEvent } from 'react';
import { BookOpen, Check, ChevronDown, FilePlus2, FileText, HelpCircle, MoreHorizontal, NotebookPen, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { t } from '@/i18n';
import Modal from '@/components/ui/Modal';
import { useNorPadStore, type Note, type Notebook } from '@/store/useNorPadStore';
import { extractPlainText, relativeTime } from './utils';
import { notebookColor } from './appearance';
import EditorPopover from './EditorPopover';
import NoteActions from './NoteActions';

const PageRow = memo(function PageRow({ note, onOpenNote }: { note: Note; onOpenNote?: () => void }) {
  const active = useNorPadStore(state => state.activeNoteId === note.id);
  const select = useNorPadStore(state => state.setActiveNote);
  const preview = useMemo(() => extractPlainText(note.content).replace(/\s+/g, ' ').slice(0, 120), [note.content]);
  return <div className={`norpad-page-row ${active ? 'is-active' : ''}`}>
    <button type="button" className="norpad-page-open" aria-current={active ? 'page' : undefined} onClick={() => { select(note.id); onOpenNote?.(); }}>
      <FileText size={18} aria-hidden="true" /><span><strong>{note.title || t('Untitled')}</strong>{preview && <span className="norpad-page-preview">{preview}</span>}<small>{relativeTime(note.updatedAt)}</small></span>
    </button>
    <NoteActions note={note} onOpenNote={onOpenNote} />
  </div>;
});

function NotebookCard({ book, pages, expanded, onToggle, onNewPage, onRename, onDelete, onOpenNote }: {
  book: Notebook; pages: Note[]; expanded: boolean; onToggle: () => void; onNewPage: () => void; onRename: () => void; onDelete: () => void; onOpenNote?: () => void;
}) {
  return <section className={`norpad-notebook ${expanded ? 'is-open' : ''}`} style={{ '--book-color': notebookColor(book.id) } as CSSProperties}>
    <div className="norpad-notebook-heading">
      <button type="button" className="norpad-notebook-open" aria-expanded={expanded} aria-label={t('toggleNotebook', { name: book.title })} onClick={onToggle}>
        <span className="norpad-cover"><NotebookPen size={22} aria-hidden="true" /></span><span><strong>{book.title}</strong><small>{t('norpad.pages', { count: pages.length })}</small></span><ChevronDown size={16} className="norpad-notebook-chevron" aria-hidden="true" />
      </button>
      <EditorPopover label={t('notebookActions', { name: book.title })} icon={<MoreHorizontal size={19} />}>
        <button className="norpad-menu-item" onClick={onNewPage}><FilePlus2 size={18} />{t('norpad.newPage')}</button>
        <button className="norpad-menu-item" onClick={onRename}><Pencil size={18} />{t('Rename notebook')}</button>
        <button className="norpad-menu-item is-danger" onClick={onDelete}><Trash2 size={18} />{t('Delete notebook (moves notes to Unfiled)')}</button>
      </EditorPopover>
    </div>
    <div className="norpad-notebook-fold" aria-hidden={!expanded} inert={!expanded}><div>
      <div className="norpad-notebook-pages">
        {pages.map(note => <PageRow key={note.id} note={note} onOpenNote={onOpenNote} />)}
        <button type="button" className="norpad-add-page" onClick={onNewPage}><Plus size={17} />{t('norpad.newPage')}</button>
      </div>
    </div></div>
  </section>;
}

export default function NotesList({ onOpenNote, onClose }: { onOpenNote?: () => void; onClose?: () => void }) {
  const { notebooks, notes, activeNotebookId, createNotebook, renameNotebook, deleteNotebook, createNote, setActiveNotebook, addGuide } = useNorPadStore();
  const [openBooks, setOpenBooks] = useState<Set<string>>(() => new Set());
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<Notebook | 'new' | null>(null);
  const [title, setTitle] = useState('');
  const [removing, setRemoving] = useState<Notebook | null>(null);
  const search = query.trim().toLocaleLowerCase();
  const grouped = useMemo(() => {
    const groups = new Map<string | null, Note[]>();
    const ids = new Set(notebooks.map(book => book.id));
    for (const note of [...notes].sort((a, b) => b.updatedAt - a.updatedAt)) {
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
  const newPage = (id?: string | null) => { if (id) expand(id); setQuery(''); createNote(id); onOpenNote?.(); };
  const editNotebook = (book: Notebook | 'new') => { setTitle(book === 'new' ? '' : book.title); setEditing(book); };
  const saveNotebook = (event: FormEvent) => {
    event.preventDefault(); if (!title.trim()) return;
    if (editing === 'new') { createNotebook(title.trim()); expand(useNorPadStore.getState().activeNotebookId!); }
    else if (editing) renameNotebook(editing.id, title.trim());
    setEditing(null); setQuery('');
  };
  return <div className="norpad-library">
    <header className="norpad-library-header"><div className="norpad-library-brand"><span className="norpad-library-logo"><NotebookPen size={23} /></span><div><h1>NorPad<span>.</span></h1><p>{t('norpad.libraryCount', { books: notebooks.length, pages: notes.length })}</p></div></div>{onClose && <button type="button" className="norpad-tool norpad-library-close" aria-label={t('Hide notes list')} onClick={onClose}><X size={19} /></button>}</header>
    <div className="norpad-library-controls">
      <div className="norpad-library-create"><button type="button" className="app-button app-button-primary" onClick={() => newPage()}><FilePlus2 size={17} />{t('norpad.newPage')}</button><button type="button" className="app-button app-button-secondary" onClick={() => editNotebook('new')}><Plus size={17} />{t('norpad.notebook')}</button></div>
      <label className="norpad-library-search"><Search size={17} aria-hidden="true" /><input type="search" aria-label={t('norpad.search')} placeholder={t('norpad.search')} value={query} onChange={event => setQuery(event.target.value)} maxLength={120} />{query && <button type="button" onClick={() => setQuery('')} aria-label={t('chat.clearSearch')}><X size={16} /></button>}</label>
    </div>
    <div className="norpad-library-scroll">
      {books.length > 0 && <h2 className="norpad-library-label"><BookOpen size={14} />{t('Notebooks')}</h2>}
      {books.map(({ book, pages }) => <NotebookCard key={book.id} book={book} pages={pages} expanded={!!search || openBooks.has(book.id)} onToggle={() => {
        setOpenBooks(previous => { const next = new Set(previous); if (next.has(book.id)) next.delete(book.id); else next.add(book.id); return next; });
        setActiveNotebook(openBooks.has(book.id) ? null : book.id);
      }} onNewPage={() => newPage(book.id)} onRename={() => editNotebook(book)} onDelete={() => setRemoving(book)} onOpenNote={onOpenNote} />)}
      {unfiled.length > 0 && <section className="norpad-unfiled"><h2 className="norpad-library-label"><FileText size={14} />{t('norpad.unfiled')}<span>{unfiled.length}</span><button type="button" className="norpad-tool" aria-label={t('Create new notes in Unfiled')} onClick={() => newPage(null)}><Plus size={17} /></button></h2>{unfiled.map(note => <PageRow key={note.id} note={note} onOpenNote={onOpenNote} />)}</section>}
      {!books.length && !unfiled.length && <div className="norpad-library-empty">{search ? <Search size={32} /> : <BookOpen size={38} />}<h2>{t(search ? 'norpad.noResults' : 'norpad.firstNotebook')}</h2>{!search && <button type="button" className="app-button app-button-secondary" onClick={() => editNotebook('new')}><Plus size={17} />{t('norpad.newNotebook')}</button>}</div>}
    </div>
    <footer className="norpad-library-footer"><span>{notebooks.find(book => book.id === activeNotebookId)?.title ?? t('norpad.unfiled')}</span><button type="button" className="norpad-tool" aria-label={t('norpad.guide')} title={t('norpad.guide')} onClick={() => { addGuide(); expand('norpad-guide-v1'); onOpenNote?.(); }}><HelpCircle size={18} /></button></footer>
    {editing && <Modal compact title={t(editing === 'new' ? 'norpad.newNotebook' : 'Rename notebook')} onClose={() => setEditing(null)}><form onSubmit={saveNotebook}><label className="block text-xs text-zinc-400">{t('Notebook name…')}<input data-autofocus required maxLength={100} value={title} onChange={event => setTitle(event.target.value)} className="norpad-name-input" /></label><div className="mt-5 flex justify-end gap-2"><button type="button" className="app-button app-button-secondary" onClick={() => setEditing(null)}>{t('Cancel')}</button><button className="app-button app-button-primary" disabled={!title.trim()}><Check size={16} />{t('Save')}</button></div></form></Modal>}
    {removing && <Modal compact title={t('norpad.deleteNotebook')} onClose={() => setRemoving(null)}><p className="break-words text-sm font-medium">{removing.title}</p><p className="mt-2 text-sm leading-6 text-zinc-400">{t('norpad.deleteNotebookHint')}</p><div className="mt-5 flex justify-end gap-2"><button className="app-button app-button-secondary" onClick={() => setRemoving(null)}>{t('Cancel')}</button><button className="app-button bg-red-500/15 text-red-300" onClick={() => { deleteNotebook(removing.id); setRemoving(null); }}>{t('norpad.deleteNotebook')}</button></div></Modal>}
  </div>;
}
