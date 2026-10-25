import type { ReactNode } from 'react';

export function Collapse({ open, id, children, className = '' }: { open: boolean; id: string; children: ReactNode; className?: string }) {
  return <div id={id} className={`landing-collapse ${className}`} data-open={open} aria-hidden={!open} inert={!open}><div>{children}</div></div>;
}
