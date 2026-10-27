import { useState, type CSSProperties } from 'react';
import { Check, Copy, FileText, FolderInput, LoaderCircle, MoreHorizontal, NotebookPen, Palette, Trash2 } from 'lucide-react';
import { t } from '@/i18n';
import Modal from '@/components/ui/Modal';
import { flushPendingEditor } from '@/lib/workspaceFlush';
import { useNorPadStore, type Note } from '@/store/useNorPadStore';
import EditorPopover from './EditorPopover';
import { notebookColor } from '@/lib/notebookColors';
import NoteColorSettings from './NoteColorSettings';
import { moveToTrash } from './trash';

export default function NoteActions({ note, onOpenNote }: { note: Note; onOpenNote?: () => void }) {
  const [action, setAction] = useState<'move' | 'delete' | 'color' | null>(null);
  const notebooks = useNorPadStore(state => state.notebooks);
  const moveNote = useNorPadStore(state => state.moveNote);
  const duplicateNote = useNorPadStore(state => state.duplicateNote);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const remove = async () => {
    if (busy) return;
    setBusy(true); setError('');
    try { await moveToTrash('NOTE', note.id); setAction(null); }
    catch (failure) { setError(failure instanceof Error ? failure.message : t('norpad.trashError')); }
    finally { setBusy(false); }
  };
  return <>
    <EditorPopover label={t('norpad.pageActions')} icon={<MoreHorizontal size={19} />}>
      <button className="norpad-menu-item" onClick={() => { flushPendingEditor(); setAction('move'); }}><FolderInput size={18} />{t('norpad.movePage')}</button>
      <button className="norpad-menu-item" onClick={() => { flushPendingEditor(); duplicateNote(note.id); onOpenNote?.(); }}><Copy size={18} />{t('norpad.duplicatePage')}</button>
      <button className="norpad-menu-item" onClick={() => setAction('color')}><Palette size={18} />{t('norpad.pageColor')}</button>
      <button className="norpad-menu-item is-danger" onClick={() => { flushPendingEditor(); setError(''); setAction('delete'); }}><Trash2 size={18} />{t('norpad.moveToTrash')}</button>
    </EditorPopover>
    {action === 'color' && <NoteColorSettings note={note} onClose={() => setAction(null)} />}
    {action === 'move' && <Modal compact title={t('norpad.movePage')} onClose={() => setAction(null)}>
      <div className="norpad-destinations">{[{ id: null, title: t('norpad.unfiled'), color: undefined }, ...notebooks].map(book => <button type="button" key={book.id ?? 'unfiled'} aria-pressed={note.notebookId === book.id} onClick={() => { flushPendingEditor(); moveNote(note.id, book.id); setAction(null); }}>
        <span className="norpad-cover is-small" style={{ '--book-color': book.id ? notebookColor(book.id, book.color) : 'var(--accent-text)' } as CSSProperties}>{book.id ? <NotebookPen size={18} /> : <FileText size={18} />}</span><span>{book.title}</span>{note.notebookId === book.id && <Check size={17} className="text-accent-soft" />}
      </button>)}</div>
    </Modal>}
    {action === 'delete' && <Modal compact title={t('norpad.moveToTrash')} onClose={() => setAction(null)}>
      <p className="mb-2 break-words text-sm font-medium">{note.title || t('Untitled')}</p><p className="text-sm leading-6 text-zinc-400">{t('norpad.trashPageHint')}</p>{error && <p role="alert" className="mt-3 text-xs text-rose-300">{error}</p>}
      <div className="mt-5 flex justify-end gap-2"><button disabled={busy} className="app-button app-button-secondary" onClick={() => setAction(null)}>{t('Cancel')}</button><button disabled={busy} className="app-button bg-red-500/15 text-red-300" onClick={() => { void remove(); }}>{busy && <LoaderCircle size={15} className="motion-safe:animate-spin" />}{t('norpad.moveToTrash')}</button></div>
    </Modal>}
  </>;
}
