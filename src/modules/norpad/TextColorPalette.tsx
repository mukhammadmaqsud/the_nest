import { Baseline, Check, RemoveFormatting } from 'lucide-react';
import type { Editor } from '@tiptap/react';
import { t } from '@/i18n';
import EditorPopover from './EditorPopover';

const colors = [
  { key: 'red', color: '#fb7185' }, { key: 'yellow', color: '#fbbf24' },
  { key: 'green', color: '#4ade80' }, { key: 'blue', color: '#60a5fa' },
  { key: 'violet', color: '#c084fc' }, { key: 'orange', color: '#fb923c' },
] as const;
export default function TextColorPalette({ editor }: { editor: Editor }) {
  const selected = editor.getAttributes('textColor').color;
  return <EditorPopover label={t('norpad.textColor')} icon={<Baseline size={16} style={{ color: selected || undefined }} />}>
    <h2 className="norpad-popover-title">{t('norpad.textColor')}</h2>
    <div className="norpad-text-colors">{colors.map(({ key, color }) => <button type="button" key={color} aria-label={t(`norpad.text.${key}`)} title={t(`norpad.text.${key}`)} aria-pressed={selected === color} style={{ color }} onMouseDown={event => event.preventDefault()} onClick={() => editor.chain().focus().setMark('textColor', { color }).run()}>{selected === color ? <Check size={20} /> : <Baseline size={23} />}</button>)}</div>
    <button type="button" className="norpad-menu-item" onMouseDown={event => event.preventDefault()} onClick={() => editor.chain().focus().unsetMark('textColor').run()}><RemoveFormatting size={17} />{t('norpad.defaultTextColor')}</button>
  </EditorPopover>;
}
