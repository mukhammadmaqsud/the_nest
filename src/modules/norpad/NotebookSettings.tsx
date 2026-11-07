import { useState, type CSSProperties, type FormEvent } from 'react';
import { Check, NotebookPen } from 'lucide-react';
import SettingsPanel from '@/components/ui/SettingsPanel';
import { t } from '@/i18n';
import { notebookColor } from '@/lib/notebookColors';
import ColorPicker from './ColorPicker';
import { useNorPadStore, type Notebook } from '@/store/useNorPadStore';

export default function NotebookSettings({ book, onClose, onSaved }: { book?: Notebook; onClose: () => void; onSaved: (id: string) => void }) {
  const [title, setTitle] = useState(book?.title ?? '');
  const [color, setColor] = useState<string | undefined>(book?.color?.toLowerCase());
  const create = useNorPadStore(state => state.createNotebook);
  const update = useNorPadStore(state => state.updateNotebook);
  const preview = color ?? (book ? notebookColor(book.id) : 'var(--accent-text)');
  const dirty = title !== (book?.title ?? '') || color !== book?.color?.toLowerCase();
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
  return <SettingsPanel title={t(book ? 'norpad.notebookSettings' : 'norpad.newNotebook')} onClose={onClose}>
    <form onSubmit={save} data-app-unsaved={dirty}>
      <div className="norpad-notebook-preview" style={{ '--book-color': preview } as CSSProperties}><span className="norpad-cover"><NotebookPen size={22} /></span><strong>{title.trim() || t('norpad.newNotebook')}</strong></div>
      <label className="block text-xs text-zinc-400">{t('norpad.notebookName')}<input data-autofocus required maxLength={100} value={title} onChange={event => setTitle(event.target.value)} className="norpad-name-input" /></label>
      <ColorPicker label={t('norpad.notebookColor')} value={color} onChange={setColor} />
      <div className="mt-5 flex justify-end gap-2"><button type="button" className="app-button app-button-secondary" onClick={onClose}>{t('Cancel')}</button><button className="app-button app-button-primary" disabled={!title.trim()}><Check size={16} />{t('Save')}</button></div>
    </form>
  </SettingsPanel>;
}
