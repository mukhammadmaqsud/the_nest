import { ChevronRight, Code, Code2, Plus } from 'lucide-react';
import type { Editor } from '@tiptap/react';
import { t } from '@/i18n';
import EditorPopover from './EditorPopover';

export default function BlockTools({ editor }: { editor: Editor }) {
  return <EditorPopover label={t('norpad.insertBlock')} icon={<Plus size={16} />}>
    <h2 className="norpad-popover-title">{t('norpad.insertBlock')}</h2>
    <button type="button" className="norpad-menu-item" onClick={() => editor.chain().focus().toggleCodeBlock().run()}><Code2 size={18} /><span>{t('norpad.codeBlock')}</span></button>
    <button type="button" className="norpad-menu-item" onClick={() => editor.chain().focus().toggleCode().run()}><Code size={18} /><span>{t('norpad.inlineCode')}</span></button>
    <button type="button" className="norpad-menu-item" onClick={() => {
      const from = editor.state.selection.from;
      editor.chain().focus().insertContent({ type: 'details', attrs: { open: true }, content: [
        { type: 'detailsSummary' }, { type: 'detailsContent', content: [{ type: 'paragraph' }] },
      ] }).run();
      let selected = false;
      editor.state.doc.descendants((node, pos) => { if (!selected && node.type.name === 'details' && pos >= from - 1) { selected = true; editor.commands.setTextSelection(pos + 2); return false; } });
    }}><ChevronRight size={18} /><span>{t('norpad.toggleBlock')}</span></button>
  </EditorPopover>;
}
