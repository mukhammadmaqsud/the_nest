import { t } from '@/i18n';
import { FileText, Plus } from 'lucide-react';

export default function EmptyState({ type, onCreateNote }: { type: 'empty' | 'select'; onCreateNote: () => void }) {
  return <div className="flex h-full flex-col items-center justify-center gap-5 px-6 py-12">
    <span className="flex h-14 w-14 items-center justify-center rounded-2xl border border-accent bg-accent-muted text-accent-soft"><FileText size={26} strokeWidth={1.5} aria-hidden="true" /></span>
    <div className="max-w-xs space-y-2 text-center">
      <h3 className="text-lg font-medium text-zinc-200">{t(type === 'empty' ? 'Every idea begins here.' : 'Nothing open')}</h3>
      <p className="text-sm leading-7 text-zinc-400">{t(type === 'empty' ? 'Create your first note and start capturing thoughts, ideas, and knowledge — distraction‑free.' : 'Select a note from the list, or create a new one to start writing.')}</p>
    </div>
    <button onClick={onCreateNote} className={`app-button ${type === 'empty' ? 'app-button-primary' : 'app-button-secondary'}`}><Plus size={16} />{t(type === 'empty' ? 'Create first note' : 'norpad.newPage')}</button>
  </div>;
}
