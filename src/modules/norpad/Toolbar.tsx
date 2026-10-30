import { t } from '@/i18n';
import React from 'react';
import {
  Bold,
  Italic,
  Underline,
  Strikethrough,
  List,
  ListOrdered,
  Table2,
  Heading1,
  Heading2,
  Minus,
  Quote,
  Code,
  Code2,
  ListCollapse,
} from 'lucide-react';
import { useEditorState, type Editor } from '@tiptap/react';
import TableToolbar from './TableToolbar';
import HighlightPalette from './HighlightPalette';
import TextColorPalette from './TextColorPalette';

// ─── Types ───────────────────────────────────────────────────────────────────

interface ToolbarProps {
  editor: Editor | null;
}

// ─── Shared Primitives (exported for TableToolbar reuse) ──────────────────────

export interface ToolbarButtonProps {
  onClick:   () => void;
  isActive?: boolean;
  title:     string;
  disabled?: boolean;
  children:  React.ReactNode;
}

export const ToolbarButton: React.FC<ToolbarButtonProps> = ({
  onClick,
  isActive,
  title,
  disabled = false,
  children,
}) => (
  <button
    type="button"
    onMouseDown={(e) => {
      // Prevent focus loss from the editor on toolbar interaction
      e.preventDefault();

    }}
    onClick={onClick} aria-label={title} aria-pressed={isActive} title={title}
    disabled={disabled}
    className={[
      'norpad-toolbar-button flex shrink-0 items-center justify-center w-11 h-11 md:w-8 md:h-8 rounded-lg [&>svg]:h-4 [&>svg]:w-4 md:[&>svg]:h-3.5 md:[&>svg]:w-3.5',
      'transition-all duration-150 active:scale-95 motion-reduce:transition-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-soft',
      isActive
        ? 'bg-accent-muted text-accent-soft'
        : 'text-zinc-400 hover:text-accent-soft hover:bg-accent-muted',
      disabled ? 'opacity-30 cursor-not-allowed' : 'cursor-pointer',
    ].join(' ')}
  >
    {children}
  </button>
);

export const Divider: React.FC = () => (
  <div className="w-px h-4 bg-white/[0.08] mx-0.5 flex-shrink-0" />
);

// ─── Toolbar ─────────────────────────────────────────────────────────────────

const Toolbar: React.FC<ToolbarProps> = ({ editor }) => {
  // Reactively track whether cursor is inside a table.
  // useEditorState subscribes to ProseMirror transactions, so this updates
  // instantly on every cursor movement — no polling, no extra effects.
  const editorState = useEditorState({
    editor,
    selector: ({ editor: ed }) => ({
      isInTable: ed?.isActive('table') ?? false,
      marks: ['bold', 'italic', 'underline', 'strike', 'highlight', 'bulletList', 'orderedList', 'blockquote', 'code'].map(mark => ed?.isActive(mark) ?? false),
      heading: ed?.getAttributes('heading').level ?? 0,
      highlightColor: ed?.getAttributes('highlight').color ?? null,
      textColor: ed?.getAttributes('textColor').color ?? null,
      codeBlock: ed?.isActive('codeBlock') ?? false,
    }),
  });
  const isInTable = editorState?.isInTable ?? false;

  if (!editor) return null;

  return (
    <div className="norpad-toolbar flex min-w-0 w-full max-w-full flex-col overflow-hidden rounded-xl border border-white/[0.08] bg-[#151518]/90 shadow-[0_8px_32px_#0004,inset_0_1px_0_#ffffff05] backdrop-blur-xl md:w-fit md:rounded-lg">

      {/* ── Main formatting row ── */}
      <div
        className="norpad-format-row flex min-w-0 items-center justify-start gap-0.5 flex-nowrap overflow-x-auto px-1 py-1 scrollbar-thin md:px-2 md:py-1 md:justify-center md:flex-wrap md:overflow-x-visible"
        aria-label={t("Formatting toolbar")}
      >
        {/* ── Text style ── */}
        <ToolbarButton
          onClick={() => editor.chain().focus().toggleBold().run()}
          isActive={editor.isActive('bold')}
          title={t("Bold (Ctrl+B)")}
        >
          <Bold size={14} strokeWidth={2.2} />
        </ToolbarButton>

        <ToolbarButton
          onClick={() => editor.chain().focus().toggleItalic().run()}
          isActive={editor.isActive('italic')}
          title={t("Italic (Ctrl+I)")}
        >
          <Italic size={14} strokeWidth={2} />
        </ToolbarButton>

        <ToolbarButton
          onClick={() => editor.chain().focus().toggleUnderline().run()}
          isActive={editor.isActive('underline')}
          title={t("Underline (Ctrl+U)")}
        >
          <Underline size={14} strokeWidth={2} />
        </ToolbarButton>

        <ToolbarButton
          onClick={() => editor.chain().focus().toggleStrike().run()}
          isActive={editor.isActive('strike')}
          title={t("Strikethrough")}
        >
          <Strikethrough size={14} strokeWidth={2} />
        </ToolbarButton>

        <TextColorPalette editor={editor} />
        <HighlightPalette editor={editor} />

        <Divider />

        {/* ── Headings ── */}
        <ToolbarButton
          onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
          isActive={editor.isActive('heading', { level: 1 })}
          title={t("Heading 1")}
        >
          <Heading1 size={14} strokeWidth={2} />
        </ToolbarButton>

        <ToolbarButton
          onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
          isActive={editor.isActive('heading', { level: 2 })}
          title={t("Heading 2")}
        >
          <Heading2 size={14} strokeWidth={2} />
        </ToolbarButton>

        <Divider />

        {/* ── Lists ── */}
        <ToolbarButton
          onClick={() => editor.chain().focus().toggleBulletList().run()}
          isActive={editor.isActive('bulletList')}
          title={t("Bullet list")}
        >
          <List size={14} strokeWidth={2} />
        </ToolbarButton>

        <ToolbarButton
          onClick={() => editor.chain().focus().toggleOrderedList().run()}
          isActive={editor.isActive('orderedList')}
          title={t("Numbered list")}
        >
          <ListOrdered size={14} strokeWidth={2} />
        </ToolbarButton>

        <ToolbarButton title={t('norpad.toggleBlock')} onClick={() => {
          const from = editor.state.selection.from;
          editor.chain().focus().insertContent({ type: 'details', attrs: { open: true }, content: [
            { type: 'detailsSummary' }, { type: 'detailsContent', content: [{ type: 'paragraph' }] },
          ] }).run();
          let selected = false;
          editor.state.doc.descendants((node, pos) => { if (!selected && node.type.name === 'details' && pos >= from - 1) { selected = true; editor.commands.setTextSelection(pos + 2); return false; } });
        }}><ListCollapse size={14} strokeWidth={2} /></ToolbarButton>

        <Divider />

        {/* ── Blocks ── */}
        <ToolbarButton
          onClick={() => editor.chain().focus().toggleBlockquote().run()}
          isActive={editor.isActive('blockquote')}
          title={t("Blockquote")}
        >
          <Quote size={14} strokeWidth={1.8} />
        </ToolbarButton>

        <ToolbarButton
          onClick={() => editor.chain().focus().setHorizontalRule().run()}
          title={t("Horizontal rule")}
        >
          <Minus size={14} strokeWidth={2} />
        </ToolbarButton>

        <Divider />

        {/* ── Table insert ── */}
        {!isInTable && (
          <ToolbarButton
            onClick={() =>
              editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()
            }
            title={t("Insert table (3×3)")}
          >
            <Table2 size={14} strokeWidth={1.8} />
          </ToolbarButton>
        )}
        <ToolbarButton title={t('norpad.codeBlock')} isActive={editor.isActive('codeBlock')} onClick={() => editor.chain().focus().toggleCodeBlock().run()}><Code2 size={14} strokeWidth={2} /></ToolbarButton>
        <ToolbarButton title={t('norpad.inlineCode')} isActive={editor.isActive('code')} onClick={() => editor.chain().focus().toggleCode().run()}><Code size={14} strokeWidth={2} /></ToolbarButton>
      </div>

      <div
        className={`overflow-hidden transition-all duration-200 ease-out motion-reduce:transition-none ${
          isInTable ? 'max-h-24 opacity-100' : 'max-h-0 pointer-events-none opacity-0'
        }`}
        aria-hidden={!isInTable}
        inert={!isInTable}
      >
        <TableToolbar editor={editor} />
      </div>

    </div>
  );
};

export default Toolbar;

