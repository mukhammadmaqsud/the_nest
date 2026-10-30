import { useMemo, useState } from 'react';
import { Check, FileText, Search } from 'lucide-react';
import SettingsPanel from '@/components/ui/SettingsPanel';
import { useNorPadStore } from '@/store/useNorPadStore';
import { t } from '@/i18n';
import { inPageOrder } from '@/lib/noteOrder';

export default function NotePicker({ selected, onSelect, onClose }: { selected: string | null; onSelect: (id: string) => void; onClose: () => void }) {
  const notes = useNorPadStore(state => state.notes);
  const notebooks = useNorPadStore(state => state.notebooks);
  const [search, setSearch] = useState('');
  const [limit, setLimit] = useState(60);
  const matching = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return inPageOrder(notes.filter(note => !query || note.title.toLocaleLowerCase().includes(query) || notebooks.find(book => book.id === note.notebookId)?.title.toLocaleLowerCase().includes(query)));
  }, [notes, notebooks, search]);
  return <SettingsPanel title={t('ruby.attachNote')} onClose={onClose} className="ruby-note-picker">
    <p className="ruby-note-picker-hint">{t('ruby.notePrivacy')}</p>
    <label className="ruby-note-search"><Search size={17} aria-hidden="true" /><input autoFocus type="search" value={search} onChange={event => { setSearch(event.target.value); setLimit(60); }} placeholder={t('ruby.findNote')} aria-label={t('ruby.findNote')} /></label>
    <div className="ruby-note-list">{matching.slice(0, limit).map(note => <button type="button" key={note.id} aria-pressed={note.id === selected} onClick={() => onSelect(note.id)}>
      <FileText size={18} aria-hidden="true" /><span><strong>{note.title || t('Untitled')}</strong><small>{notebooks.find(book => book.id === note.notebookId)?.title || t('norpad.unfiled')}</small></span>{note.id === selected && <Check size={17} aria-hidden="true" />}
    </button>)}</div>
    {!matching.length && <p className="ruby-note-picker-empty">{t(notes.length ? 'ruby.noMatchingNotes' : 'ruby.noNotes')}</p>}
    {matching.length > limit && <button type="button" className="app-button app-button-secondary mt-4 w-full" onClick={() => setLimit(value => value + 60)}>{t('ruby.moreNotes')}</button>}
  </SettingsPanel>;
}
