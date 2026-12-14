import { BRAND_MARK_PATHS, BRAND_NAME, BRAND_VIEW_BOX, BRAND_MARK_STROKE } from '@/lib/branding';

export interface LogoProps {
  showText?: boolean;
  className?: string;
  iconClassName?: string;
  layout?: 'horizontal' | 'vertical';
}

export default function Logo({ showText = true, className = '', iconClassName = 'h-10 w-10', layout = 'horizontal' }: LogoProps) {
  return <span role="img" aria-label={BRAND_NAME} className={`ano-logo relative inline-flex shrink-0 items-center gap-2 ${layout === 'vertical' ? 'flex-col' : ''} ${className}`}>
    <svg viewBox={BRAND_VIEW_BOX} fill="none" aria-hidden="true" focusable="false" className={`shrink-0 text-white ${iconClassName}`}>
      <g stroke="currentColor" strokeWidth={BRAND_MARK_STROKE} strokeLinecap="round" strokeLinejoin="round">
        {BRAND_MARK_PATHS.map(path => <path key={path} d={path} />)}
      </g>
    </svg>
    <span aria-hidden="true" className="ano-logo-dot" />
    {showText && <span className="whitespace-nowrap font-sans text-lg font-semibold tracking-tight text-zinc-100">{BRAND_NAME}</span>}
  </span>;
}
