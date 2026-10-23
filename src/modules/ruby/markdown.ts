import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import type { RootContent, PhrasingContent } from 'mdast';

type Mark = { type: string; attrs?: Record<string, unknown> };
type EditorNode = { type: string; attrs?: Record<string, unknown>; text?: string; marks?: Mark[]; content?: EditorNode[] };

export function markdownUrl(value: string): string {
  if (Array.from(value).some(char => char.charCodeAt(0) <= 32 || char.charCodeAt(0) === 127)) return '';
  return /^[a-z][a-z\d+.-]*:/i.test(value) && !/^(https?:|mailto:)/i.test(value) ? '' : value;
}

function inline(nodes: PhrasingContent[], marks: Mark[] = []): EditorNode[] {
  return nodes.flatMap((node): EditorNode[] => {
    if (node.type === 'text' || node.type === 'inlineCode') return node.value ? [{ type: 'text', text: node.value, ...(marks.length || node.type === 'inlineCode' ? { marks: [...marks, ...(node.type === 'inlineCode' ? [{ type: 'code' }] : [])] } : {}) }] : [];
    if (node.type === 'break') return [{ type: 'hardBreak' }];
    if (node.type === 'strong' || node.type === 'emphasis' || node.type === 'delete') return inline(node.children, [...marks, { type: node.type === 'strong' ? 'bold' : node.type === 'emphasis' ? 'italic' : 'strike' }]);
    if (node.type === 'link') {
      const href = markdownUrl(node.url);
      return inline(node.children, href ? [...marks, { type: 'link', attrs: { href, target: '_blank', rel: 'noopener noreferrer' } }] : marks);
    }
    if (node.type === 'image') return node.alt ? [{ type: 'text', text: node.alt }] : [];
    if (node.type === 'linkReference') return inline(node.children, marks);
    return [];
  });
}

const paragraph = (content: EditorNode[] = []): EditorNode => ({ type: 'paragraph', ...(content.length ? { content } : {}) });

function blocks(nodes: RootContent[]): EditorNode[] {
  return nodes.flatMap((node): EditorNode[] => {
    switch (node.type) {
      case 'paragraph': return [paragraph(inline(node.children))];
      case 'heading': return [{ type: 'heading', attrs: { level: node.depth }, content: inline(node.children) }];
      case 'blockquote': return [{ type: 'blockquote', content: blocks(node.children) }];
      case 'code': return [{ type: 'codeBlock', attrs: { language: node.lang ?? null }, ...(node.value ? { content: [{ type: 'text', text: node.value }] } : {}) }];
      case 'thematicBreak': return [{ type: 'horizontalRule' }];
      case 'list': return [{ type: node.ordered ? 'orderedList' : 'bulletList', ...(node.ordered ? { attrs: { start: node.start ?? 1 } } : {}), content: node.children.map(item => ({ type: 'listItem', content: blocks(item.children) })) }];
      case 'table': return [{ type: 'table', content: node.children.map((row, index) => ({ type: 'tableRow', content: row.children.map(cell => ({ type: index === 0 ? 'tableHeader' : 'tableCell', content: [paragraph(inline(cell.children))] })) })) }];
      default: return [];
    }
  });
}

const parser = unified().use(remarkParse).use(remarkGfm);
export function markdownDocument(text: string): EditorNode[] {
  return blocks(parser.parse(text).children);
}
