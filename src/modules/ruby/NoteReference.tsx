import { ChevronDown, FileText } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useNorPadStore } from '@/store/useNorPadStore';
import { t } from '@/i18n';
import type { RubyNoteContext } from './ruby';

/** History shows the snapshot actually submitted, not a silently updated page. */
export default function NoteReference({ context }: { context: RubyNoteContext }) {
  const exists = useNorPadStore(state => state.notes.some(note => note.id === context.id));
  return <details className="ruby-note-reference">
    <summary><FileText size={14} aria-hidden="true" /><span>{context.title || t('Untitled')}</span><ChevronDown size={14} className="ruby-reference-chevron" aria-hidden="true" /></summary>
    <p className="ruby-note-reference-label">{t('ruby.noteSnapshot')}</p>
    {context.truncated && <p className="ruby-note-warning">{t('ruby.noteTruncated')}</p>}
    <pre>{context.text || t('ruby.noteEmpty')}</pre>
    {exists && <Link to={`/app/norpad?note=${encodeURIComponent(context.id)}`}>{t('ruby.openSourceNote')}</Link>}
  </details>;
}
