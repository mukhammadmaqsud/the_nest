import { useState } from 'react';
import { FileText } from 'lucide-react';
import SettingsPanel from '@/components/ui/SettingsPanel';
import { t } from '@/i18n';
import { flushPendingEditor } from '@/lib/workspaceFlush';
import { useNorPadStore, type Note } from '@/store/useNorPadStore';
import ColorPicker from './ColorPicker';

export default function NoteColorSettings({ note, onClose }: { note: Note; onClose: () => void }) {
  const [color, setColor] = useState(note.color?.toLowerCase());
  const update = useNorPadStore(s => s.updateNote);
  return <SettingsPanel title={t('norpad.pageColor')} onClose={onClose}>
    <p data-app-unsaved={color !== note.color?.toLowerCase()} className="flex min-w-0 items-center gap-3 text-sm"><FileText size={22} className="shrink-0" style={{ color: color || 'var(--ui-muted)' }} /><span className="break-words">{note.title || t('Untitled')}</span></p>
    <ColorPicker label={t('norpad.pageColor')} value={color} onChange={setColor} />
    <div className="mt-5 flex justify-end gap-2"><button type="button" className="app-button app-button-secondary" onClick={onClose}>{t('Cancel')}</button><button type="button" className="app-button app-button-primary" onClick={() => { flushPendingEditor(); update(note.id, { color }); onClose(); }}>{t('Save')}</button></div>
  </SettingsPanel>;
}
