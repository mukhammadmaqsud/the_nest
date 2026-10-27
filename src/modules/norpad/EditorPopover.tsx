import { useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useBackLayer } from '@/lib/useBackLayer';

export default function EditorPopover({ label, icon, children, className = '', stayOpen = false, width = 320 }: { label: string; icon: ReactNode; children: ReactNode; className?: string; stayOpen?: boolean; width?: number }) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const close = () => popup.current?.hidePopover();
  useBackLayer(open, close, 70);
  useLayoutEffect(() => {
    if (!open) return;
    const position = () => {
      const anchor = button.current!, panel = popup.current!;
      const viewport = window.visualViewport;
      const left = (viewport?.offsetLeft ?? 0) + 12, top = (viewport?.offsetTop ?? 0) + 12;
      const right = left + (viewport?.width ?? innerWidth) - 24, bottom = top + (viewport?.height ?? innerHeight) - 24;
      const rect = anchor.getBoundingClientRect();
      panel.style.width = `${Math.min(width, right - left)}px`;
      const height = Math.min(panel.scrollHeight, bottom - top);
      panel.style.maxHeight = `${bottom - top}px`;
      panel.style.left = `${Math.max(left, Math.min(rect.right - panel.offsetWidth, right - panel.offsetWidth))}px`;
      panel.style.top = `${Math.max(top, Math.min(rect.bottom + 6 + height <= bottom ? rect.bottom + 6 : rect.top - height - 6, bottom - height))}px`;
    };
    position();
    const observer = new ResizeObserver(position);
    observer.observe(popup.current!);
    document.addEventListener('scroll', position, true);
    window.addEventListener('resize', position);
    window.visualViewport?.addEventListener('resize', position);
    window.visualViewport?.addEventListener('scroll', position);
    return () => {
      observer.disconnect(); document.removeEventListener('scroll', position, true); window.removeEventListener('resize', position);
      window.visualViewport?.removeEventListener('resize', position); window.visualViewport?.removeEventListener('scroll', position);
    };
  }, [open, width]);
  return <>
    <button ref={button} type="button" className={`norpad-tool ${className}`} aria-label={label} title={label} aria-haspopup="dialog" aria-expanded={open} popoverTarget={id} onMouseDown={event => event.preventDefault()}>{icon}</button>
    <div ref={popup} id={id} popover="auto" role="dialog" aria-label={label} className="norpad-popover" onBeforeToggle={event => setOpen(event.newState === 'open')} onClick={event => {
      if (!stayOpen && event.target instanceof Element && event.target.closest('button') && popup.current?.matches(':popover-open')) close();
    }}>
      {children}
    </div>
  </>;
}
