import { Check, Highlighter, RemoveFormatting } from 'lucide-react';
import type { Editor } from '@tiptap/react';
import { t } from '@/i18n';
import EditorPopover from './EditorPopover';

const colors = [
  { key: 'yellow', color: '#fde68a' }, { key: 'green', color: '#bbf7d0' },
  { key: 'blue', color: '#bfdbfe' }, { key: 'pink', color: '#fbcfe8' },
  { key: 'violet', color: '#ddd6fe' }, { key: 'orange', color: '#fed7aa' },
] as const;
export default function HighlightPalette({ editor }: { editor: Editor }) {
  const selected = editor.getAttributes('highlight').color;
  return <EditorPopover label={t('norpad.highlightColor')} icon={<Highlighter size={16} />}>
      <h2 className="norpad-popover-title">{t('norpad.highlightColor')}</h2>
      <div className="norpad-highlight-colors">{colors.map(({ key, color }) => <button type="button" key={color} aria-label={t(`norpad.highlight.${key}`)} title={t(`norpad.highlight.${key}`)} aria-pressed={selected === color} style={{ backgroundColor: color }} onMouseDown={event => event.preventDefault()} onClick={() => { editor.chain().focus().setHighlight({ color }).run(); }}>{selected === color ? <Check size={19} /> : <Highlighter size={17} />}</button>)}</div>
      <button type="button" className="norpad-menu-item" onMouseDown={event => event.preventDefault()} onClick={() => { editor.chain().focus().unsetHighlight().run(); }}><RemoveFormatting size={17} />{t('norpad.removeHighlight')}</button>
  </EditorPopover>;
}
