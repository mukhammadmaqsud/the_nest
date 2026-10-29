import { Mark, Node, mergeAttributes } from '@tiptap/react';
import { t } from '@/i18n';

const safeColor = (value: unknown) => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value : null;
export const TextColor = Mark.create({
  name: 'textColor',
  addAttributes() { return { color: { default: null, parseHTML: element => safeColor(element.getAttribute('data-text-color')) } }; },
  parseHTML() { return [{ tag: 'span[data-text-color]' }]; },
  renderHTML({ HTMLAttributes }) {
    const color = safeColor(HTMLAttributes.color);
    return ['span', color ? { 'data-text-color': color, style: `color:${color}` } : {}, 0];
  },
});

export const DetailsSummary = Node.create({
  name: 'detailsSummary', content: 'inline*', defining: true, selectable: false,
  parseHTML() { return [{ tag: 'summary' }, { tag: '[data-type="detailsSummary"]' }]; },
  renderHTML() { return ['summary', { 'data-placeholder': t('norpad.toggleTitle') }, 0]; },
});
export const DetailsContent = Node.create({
  name: 'detailsContent', content: 'block+', defining: true, selectable: false,
  parseHTML() { return [{ tag: '[data-type="detailsContent"]' }]; },
  renderHTML() { return ['div', { 'data-type': 'detailsContent' }, 0]; },
});
export const Details = Node.create({
  name: 'details', group: 'block', content: 'detailsSummary detailsContent', defining: true,
  addAttributes() { return { open: { default: true, parseHTML: element => element.hasAttribute('open') } }; },
  parseHTML() { return [{ tag: 'details' }]; },
  renderHTML({ node, HTMLAttributes }) {
    const { open: _open, ...rest } = HTMLAttributes;
    return ['details', mergeAttributes(rest, { ...(node.attrs.open ? { open: '' } : {}) }), 0];
  },
  addKeyboardShortcuts() {
    return { Enter: () => {
      const { $from } = this.editor.state.selection;
      if ($from.parent.type.name !== 'detailsSummary') return false;
      const position = $from.before($from.depth - 1);
      const target = $from.after($from.depth) + 2;
      return this.editor.chain().command(({ tr }) => { tr.setNodeMarkup(position, undefined, { open: true }); return true; }).setTextSelection(target).run();
    } };
  },
  addNodeView() {
    return ({ node, editor, getPos }) => {
      const dom = document.createElement('div');
      dom.className = 'norpad-toggle';
      const button = document.createElement('button');
      button.type = 'button'; button.contentEditable = 'false'; button.className = 'norpad-toggle-button';
      button.innerHTML = '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M5 3 12 8 5 13Z" fill="currentColor"/></svg>';
      const contentDOM = document.createElement('div'); contentDOM.className = 'norpad-toggle-content';
      dom.append(button, contentDOM);
      const update = (next: typeof node) => {
        node = next; dom.dataset.open = String(next.attrs.open);
        button.setAttribute('aria-expanded', String(next.attrs.open));
        button.setAttribute('aria-label', t(next.attrs.open ? 'norpad.collapseBlock' : 'norpad.expandBlock'));
      };
      update(node);
      button.onmousedown = event => event.preventDefault();
      button.onclick = () => {
        const position = getPos();
        if (position !== undefined) {
          const closing = node.attrs.open;
          const selection = editor.state.selection;
          const inBody = selection.from >= position + node.firstChild!.nodeSize + 1 && selection.to < position + node.nodeSize;
          editor.view.dispatch(editor.state.tr.setNodeMarkup(position, undefined, { ...node.attrs, open: !node.attrs.open }));
          if (closing && inBody) editor.commands.setTextSelection(position + 2);
        }
      };
      return { dom, contentDOM, update: next => { if (next.type !== node.type) return false; update(next); return true; },
        stopEvent: event => button.contains(event.target as globalThis.Node),
        ignoreMutation: mutation => mutation.type !== 'selection' && (mutation.target === dom || button.contains(mutation.target)),
      };
    };
  },
});
