export interface LogoProps {
  showText?: boolean;
  className?: string;
  iconClassName?: string;
  layout?: 'horizontal' | 'vertical';
}

export default function Logo({ showText = true, className = '', iconClassName = 'h-8 w-8', layout = 'horizontal' }: LogoProps) {
  return <span role="img" aria-label="The Nest" className={`inline-flex shrink-0 items-center gap-2 ${layout === 'vertical' ? 'flex-col' : ''} ${className}`}>
    <svg viewBox="0 0 48 48" fill="none" aria-hidden="true" focusable="false" className={`shrink-0 text-accent ${iconClassName}`}>
      <path d="M10 36V14L30 36V14" stroke="currentColor" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="40" cy="8" r="3.5" fill="currentColor" />
    </svg>
    {showText && <span className="whitespace-nowrap font-sans text-xs font-semibold uppercase tracking-widest text-zinc-100">THE NEST</span>}
  </span>;
}
