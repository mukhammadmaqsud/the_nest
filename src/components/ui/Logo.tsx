export interface LogoProps {
  showText?: boolean;
  className?: string;
  iconClassName?: string;
  layout?: 'horizontal' | 'vertical';
}

export default function Logo({ showText = true, className = '', iconClassName = 'h-10 w-10', layout = 'horizontal' }: LogoProps) {
  return <span role="img" aria-label="AnorDesk" className={`inline-flex shrink-0 items-center gap-2 ${layout === 'vertical' ? 'flex-col' : ''} ${className}`}>
    <svg viewBox="0 0 48 50" fill="none" aria-hidden="true" focusable="false" className={`shrink-0 text-white ${iconClassName}`}>
      <g stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M18 12 16 5l5 3 3-5 4 5 5-3-3 8" />
        <path d="M30 13l6 3.5a9 9 0 0 1 4.5 7.8v10.2a8 8 0 0 1-4 6.9l-8.5 4.9a8 8 0 0 1-8 0L12 41.4a8 8 0 0 1-4-6.9V24.3a9 9 0 0 1 4.5-7.8L33 5" />
        <path d="M24 16v12m0 0-10 6m10-6 10 6" />
      </g>
    </svg>
    {showText && <span className="whitespace-nowrap font-sans text-lg font-semibold tracking-tight text-zinc-100">AnorDesk</span>}
  </span>;
}
