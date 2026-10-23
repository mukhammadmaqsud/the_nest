import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { markdownUrl } from './markdown';

export default function Markdown({ children }: { children: string }) {
  return <div className="ruddy-markdown"><ReactMarkdown remarkPlugins={[remarkGfm]} skipHtml urlTransform={markdownUrl} components={{
    table: ({ children }) => <div className="ruddy-table" role="region" tabIndex={0} aria-label="Table"><table>{children}</table></div>,
    a: ({ href, children }) => href ? <a href={href} target="_blank" rel="noopener noreferrer">{children}</a> : <span>{children}</span>,
    img: ({ alt }) => alt ? <span>{alt}</span> : null,
  }}>{children}</ReactMarkdown></div>;
}
