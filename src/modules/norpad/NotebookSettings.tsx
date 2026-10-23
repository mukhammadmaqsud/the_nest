import { useState, type CSSProperties, type FormEvent } from 'react';
import { Check, NotebookPen, RotateCcw } from 'lucide-react';
import Modal from '@/components/ui/Modal';
import { t } from '@/i18n';
import { notebookColor, notebookColors } from '@/lib/notebookColors';
import { useNorPadStore, type Notebook } from '@/store/useNorPadStore';

export default function NotebookSettings({ book, onClose, onSaved }: { book?: Notebook; onClose: () => void; onSaved: (id: string) => void }) {
  const [title, setTitle] = useState(book?.title ?? '');
  const [color, setColor] = useState<string | undefined>(book?.color?.toLowerCase());
  const create = useNorPadStore(state => state.createNotebook);
  const update = useNorPadStore(state => state.updateNotebook);
  const preview = color ?? (book ? notebookColor(book.id) : 'var(--accent-text)');
  const save = (event: FormEvent) => {
    event.preventDefault();
    if (!title.trim()) return;
    if (book) {
      const patch: Partial<Pick<Notebook, 'title' | 'color'>> = {};
      if (title.trim() !== book.title) patch.title = title.trim();
      if (color !== book.color) patch.color = color;
      update(book.id, patch);
      onSaved(book.id);
    } else {
      create(title.trim(), color);
      onSaved(useNorPadStore.getState().activeNotebookId!);
    }
  };
  return <Modal compact title={t(book ? 'norpad.notebookSettings' : 'norpad.newNotebook')} onClose={onClose}>
    <form onSubmit={save}>
      <div className="norpad-notebook-preview" style={{ '--book-color': preview } as CSSProperties}><span className="norpad-cover"><NotebookPen size={22} /></span><strong>{title.trim() || t('norpad.newNotebook')}</strong></div>
      <label className="block text-xs text-zinc-400">{t('norpad.notebookName')}<input data-autofocus required maxLength={100} value={title} onChange={event => setTitle(event.target.value)} className="norpad-name-input" /></label>
      <fieldset className="norpad-color-field"><legend>{t('norpad.notebookColor')}</legend><div className="norpad-color-options">{notebookColors.map(option => <button type="button" key={option.value} aria-label={t(`norpad.color.${option.name}`)} title={t(`norpad.color.${option.name}`)} aria-pressed={color === option.value} style={{ '--book-color': option.value } as CSSProperties} onClick={() => setColor(option.value)}><span>{color === option.value && <Check size={16} strokeWidth={2.5} />}</span></button>)}</div>
        <button type="button" className="norpad-color-auto" aria-pressed={color === undefined} onClick={() => setColor(undefined)}><RotateCcw size={15} /><span>{t('norpad.automaticColor')}</span>{color === undefined && <Check size={15} />}</button>
      </fieldset>
      <div className="mt-5 flex justify-end gap-2"><button type="button" className="app-button app-button-secondary" onClick={onClose}>{t('Cancel')}</button><button className="app-button app-button-primary" disabled={!title.trim()}><Check size={16} />{t('Save')}</button></div>
    </form>
  </Modal>;
}
