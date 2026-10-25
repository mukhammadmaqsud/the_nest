import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { BookOpen, Check, ChevronDown, FilePlus2, FileText, NotebookPen, PanelLeft, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import { EditorContent, useEditor, type JSONContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Highlight from '@tiptap/extension-highlight';
import Underline from '@tiptap/extension-underline';
import Typography from '@tiptap/extension-typography';
import { Table, TableRow, TableHeader, TableCell } from '@tiptap/extension-table';
import Toolbar from '@/modules/norpad/Toolbar';
import PaperControls from '@/modules/norpad/PaperControls';
import type { PaperAppearance } from '@/modules/norpad/appearance';
import { observeTitleSize, resizeTitle } from '@/modules/norpad/titleSize';
import { t } from '@/i18n';
import { demoBooks, demoPages, type DemoPage } from './demo';
import { Collapse } from './LandingMotion';
import { useBackLayer } from '@/lib/useBackLayer';

function PageEditor({ libraryId, page, update, remove, toggleLibrary, paper, setPaper, libraryOpen }: { libraryId: string; libraryOpen: boolean; paper: PaperAppearance; setPaper: (paper: PaperAppearance) => void; page: DemoPage; update: (patch: Partial<DemoPage>) => void; remove: () => void; toggleLibrary: () => void }) {
  const title = useRef<HTMLTextAreaElement>(null);
  useEffect(() => title.current ? observeTitleSize(title.current) : undefined, []);
  useLayoutEffect(() => { if (title.current) resizeTitle(title.current); }, [page.title]);
  const editor = useEditor({
    immediatelyRender: false,
    extensions: [StarterKit.configure({ heading: { levels: [1, 2, 3] }, underline: false }), Highlight.configure({ multicolor: true }), Underline, Typography, Table.configure({ resizable: true, cellMinWidth: 40 }), TableRow, TableHeader, TableCell],
    content: page.content,
    shouldRerenderOnTransaction: false,
    editorProps: { attributes: { class: 'tiptap norpad-prose', 'aria-label': t('demo.noteContent'), spellcheck: 'true' } },
    onUpdate: ({ editor: current }) => update({ content: current.getJSON() as JSONContent }),
  });
  return <div className="demo-note-editor norpad-editor" data-tone={paper.tone}>
    <div className="demo-note-top"><button type="button" className="demo-icon" onClick={toggleLibrary} aria-label={t(libraryOpen ? 'Hide notes list' : 'Show notes list')} aria-expanded={libraryOpen} aria-controls={libraryId}><PanelLeft size={17} /></button><span>{page.title || t('Untitled')}</span><PaperControls value={paper} onChange={setPaper} /><button type="button" className="demo-icon" onClick={remove} aria-label={t('demo.deletePage')}><Trash2 size={16} /></button></div>
    <div className="demo-note-scroll"><div className="demo-note-toolbar"><Toolbar editor={editor} /></div><article className="demo-note-paper norpad-paper" data-pattern={paper.pattern}><textarea ref={title} rows={1} maxLength={80} aria-label={t('demo.noteTitle')} className="demo-note-title norpad-title" value={page.title} onChange={e => update({ title: e.target.value })} /><div className="demo-title-rule" aria-hidden="true" /><EditorContent editor={editor} /></article></div>
    <footer className="demo-note-footer"><span>NorPad</span><span><Check size={12} />{t('demo.localNote')}</span></footer>
  </div>;
}

export default function NotesPreview({ visible }: { visible: boolean }) {
  const id = useId();
  const libraryId = `${id}-library`;
  const [paper, setPaper] = useState<PaperAppearance>({ pattern: 'plain', tone: 'theme' });
  const [books, setBooks] = useState(demoBooks);
  const [pages, setPages] = useState(demoPages);
  const [deleted, setDeleted] = useState<DemoPage[]>([]);
  const [selected, setSelected] = useState('mitosis');
  const [targetBook, setTargetBook] = useState('biology');
  const [expanded, setExpanded] = useState(new Set(['biology']));
  const [library, setLibrary] = useState(() => typeof window === 'undefined' || window.innerWidth >= 768);
  const [small, setSmall] = useState(() => typeof window !== 'undefined' && window.innerWidth < 768);
  const [trash, setTrash] = useState(false);
  const [newBook, setNewBook] = useState(false);
  const [bookName, setBookName] = useState('');
  useEffect(() => { const media = window.matchMedia('(max-width:767px)'); const resize = () => { setSmall(media.matches); setLibrary(!media.matches); }; media.addEventListener('change', resize); return () => media.removeEventListener('change', resize); }, []);
  useBackLayer(visible && small && library, () => setLibrary(false), 40);
  useBackLayer(visible && library && newBook, () => setNewBook(false), 50);
  const page = pages.find(item => item.id === selected) ?? pages[0];
  const update = (patch: Partial<DemoPage>) => setPages(current => current.map(item => item.id === page?.id ? { ...item, ...patch } : item));
  const createPage = () => {
    if ((pages.length + deleted.length) >= 12) return;
    const book = books.some(item => item.id === targetBook) ? targetBook : books[0].id;
    const next = { id: crypto.randomUUID(), book, title: t('Untitled'), content: { type: 'doc', content: [{ type: 'paragraph' }] } };
    setPages(current => [...current, next]); setSelected(next.id); setExpanded(current => new Set([...current, book])); setTrash(false); if (small) setLibrary(false);
  };
  const remove = () => { if (!page) return; setDeleted(current => [...current, page]); setPages(current => current.filter(item => item.id !== page.id)); };
  return <div className="demo-norpad norpad-root" data-mobile-library={library}>
    <aside id={libraryId} inert={!library} aria-hidden={!library} className="demo-library norpad-library" aria-label={t('landing.notebooks')}>
      <div className="demo-library-brand"><NotebookPen size={20} /><strong>NorPad<span>.</span></strong><button type="button" className="demo-icon demo-library-close" onClick={() => setLibrary(false)} aria-label={t('demo.close')}><X size={17} /></button></div>
      <div className="demo-library-create"><button type="button" disabled={(pages.length + deleted.length) >= 12} onClick={createPage}><FilePlus2 size={15} />{t('norpad.newPage')}</button><button type="button" disabled={books.length >= 5} onClick={() => setNewBook(value => !value)} aria-expanded={newBook}><Plus size={15} />{t('Notebook')}</button></div>
      <Collapse open={newBook} id={`${id}-new-book`}><form className="demo-new-book" onSubmit={event => { event.preventDefault(); if (!bookName.trim() || books.length >= 5) return; const id = crypto.randomUUID(); setBooks(current => [...current, { id, title: bookName.trim(), color: '#7db4e8' }]); setExpanded(current => new Set([...current, id])); setTargetBook(id); setBookName(''); setNewBook(false); }}><label className="sr-only" htmlFor={`${id}-book-name`}>{t('demo.bookName')}</label><input id={`${id}-book-name`} maxLength={40} value={bookName} onChange={e => setBookName(e.target.value)} placeholder={t('demo.bookName')} /><button type="submit" className="demo-icon" aria-label={t('demo.add')} disabled={!bookName.trim()}><Check size={16} /></button></form></Collapse>
      <div className="demo-library-books"><p className="norpad-library-label"><BookOpen size={12} />{t('landing.notebooks')}</p>{books.map(book => <section key={book.id} className={`norpad-notebook ${expanded.has(book.id) ? 'is-open' : ''}`} style={{ '--book-color': book.color } as CSSProperties}>
        <button type="button" className="norpad-notebook-open" aria-expanded={expanded.has(book.id)} aria-controls={`${id}-book-${book.id}`} onClick={() => { setTargetBook(book.id); setExpanded(current => { const next = new Set(current); if (next.has(book.id)) next.delete(book.id); else next.add(book.id); return next; }); }}><ChevronDown size={18} className="norpad-notebook-chevron" /><span className="norpad-tree-icon"><NotebookPen size={16} /></span><strong>{book.title}</strong><small>{pages.filter(item => item.book === book.id).length}</small></button>
        <Collapse open={expanded.has(book.id)} id={`${id}-book-${book.id}`}><div className="norpad-notebook-pages">{pages.filter(item => item.book === book.id).map(item => <button key={item.id} type="button" className={`demo-page norpad-page-open ${item.id === page?.id && !trash ? 'is-active' : ''}`} aria-current={item.id === page?.id && !trash ? 'page' : undefined} onClick={() => { setSelected(item.id); setTargetBook(item.book); setTrash(false); if (small) setLibrary(false); }}><FileText size={14} /><span>{item.title || t('Untitled')}</span></button>)}</div></Collapse>
      </section>)}</div>
      <button type="button" className="demo-trash" aria-pressed={trash} onClick={() => { setTrash(value => !value); if (small) setLibrary(false); }}><Trash2 size={15} />{t('norpad.trash')}{deleted.length > 0 && <span>{deleted.length}</span>}</button>
    </aside>
    {trash ? <div className="demo-trash-view"><div className="demo-note-top"><button type="button" className="demo-icon" onClick={() => setLibrary(value => !value)} aria-label={t('Show notes list')}><PanelLeft size={17} /></button><h3>{t('norpad.trash')}</h3><button className="demo-icon" onClick={() => setTrash(false)} aria-label={t('demo.close')}><X size={17} /></button></div><p>{t('demo.trashHint')}</p>{deleted.length ? deleted.map(item => <div key={item.id}><FileText size={17} /><span>{item.title || t('Untitled')}</span><button type="button" className="demo-icon" aria-label={t('demo.restorePage', { name: item.title })} onClick={() => { setPages(current => [...current, item]); setDeleted(current => current.filter(entry => entry.id !== item.id)); setSelected(item.id); setTrash(false); }}><RotateCcw size={16} /></button></div>) : <p>{t('demo.trashEmpty')}</p>}</div> : page ? <PageEditor libraryId={libraryId} key={page.id} page={page} libraryOpen={library} paper={paper} setPaper={setPaper} update={update} remove={remove} toggleLibrary={() => setLibrary(value => !value)} /> : <div className="demo-pad-empty"><NotebookPen size={28} /><p>{t('demo.newNoteHint')}</p><button type="button" className="app-button app-button-primary" onClick={createPage}>{t('norpad.newPage')}</button></div>}
  </div>;
}
