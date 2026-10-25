import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';

// Progressive enhancement: server HTML and reduced-motion views stay visible.
export function Reveal({ children, className = '', delay = 0 }: { children: ReactNode; className?: string; delay?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = ref.current;
    if (!element || !('IntersectionObserver' in window) || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const bounds = element.getBoundingClientRect();
    if (bounds.top < innerHeight - 40 && bounds.bottom > 0) return;
    element.dataset.reveal = 'waiting';
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) { element.dataset.reveal = 'visible'; observer.disconnect(); }
    }, { threshold: 0.1, rootMargin: '0px 0px -32px 0px' });
    observer.observe(element);
    return () => { observer.disconnect(); delete element.dataset.reveal; };
  }, []);
  return <div ref={ref} className={`landing-reveal ${className}`} style={{ '--reveal-delay': `${delay}ms` } as CSSProperties}>{children}</div>;
}

export function Collapse({ open, id, children, className = '' }: { open: boolean; id: string; children: ReactNode; className?: string }) {
  return <div id={id} className={`landing-collapse ${className}`} data-open={open} aria-hidden={!open} inert={!open}><div>{children}</div></div>;
}
