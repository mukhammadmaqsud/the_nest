import { t } from '@/i18n';
import React from 'react';
import { Columns3, Rows3, Trash2, Plus } from 'lucide-react';
import { type Editor } from '@tiptap/react';

// ─── Types ───────────────────────────────────────────────────────────────────

interface TableToolbarProps {
  editor: Editor;
}

// ─── Danger Button ────────────────────────────────────────────────────────────
// Destructive actions get a red hover state instead of the standard accent.

interface TableActionProps {
  onClick:  () => void;
  title:    string;
  children: React.ReactNode;
  label:    string;
  danger?:  boolean;
}

const TableAction: React.FC<TableActionProps> = ({ onClick, title, children, label, danger = false }) => (
  <button
    type="button"
    onMouseDown={(e) => { e.preventDefault(); e.stopPropagation(); }}
    onClick={onClick}
    aria-label={title} title={title}
    className={[
      'flex h-7 shrink-0 items-center gap-1.5 rounded-lg px-2 text-[10px] font-medium',
      'cursor-pointer transition-all duration-150 active:scale-95 motion-reduce:transition-none',
      danger
        ? 'text-zinc-500 hover:bg-red-400/10 hover:text-red-300'
        : 'text-zinc-400 hover:bg-accent-muted hover:text-accent-soft',
    ].join(' ')}
  >
    {children}
    <span className="whitespace-nowrap">{label}</span>
  </button>
);

// ─── Table Toolbar ────────────────────────────────────────────────────────────

const TableToolbar: React.FC<TableToolbarProps> = ({ editor }) => (
  <div
    className="flex flex-nowrap items-center justify-start gap-0.5 overflow-x-auto border-t border-white/[0.06] bg-white/[0.015] px-2 py-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden md:flex-wrap md:justify-center md:overflow-x-visible"
    aria-label={t("Table editing controls")}
  >
    <TableAction
      onClick={() => editor.chain().focus().addRowAfter().run()}
      title={t("Add row below")}
      label={t("Add Row Below")}
    >
      <span className="relative"><Rows3 size={12} /><Plus size={8} className="absolute -bottom-1 -right-1" /></span>
    </TableAction>
    <TableAction
      onClick={() => editor.chain().focus().addColumnAfter().run()}
      title={t("Add column right")}
      label={t("Add Column Right")}
    >
      <span className="relative"><Columns3 size={12} /><Plus size={8} className="absolute -bottom-1 -right-1" /></span>
    </TableAction>
    <TableAction
      onClick={() => editor.chain().focus().deleteColumn().run()}
      title={t("Delete active column")}
      label={t("Delete Column")}
      danger
    >
      <Columns3 size={12} />
    </TableAction>
    <TableAction
      onClick={() => editor.chain().focus().deleteRow().run()}
      title={t("Delete active row")}
      label={t("Delete Row")}
      danger
    >
      <Rows3 size={12} />
    </TableAction>
    <TableAction
      onClick={() => editor.chain().focus().deleteTable().run()}
      title={t("Delete table")}
      label={t("Delete Table")}
      danger
    >
      <Trash2 size={12} />
    </TableAction>
  </div>
);

export default TableToolbar;

