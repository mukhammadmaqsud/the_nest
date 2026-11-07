import { useEffect, useId, useRef, type ReactNode, type Ref } from 'react';
import { ArrowLeft, X } from 'lucide-react';
import { t } from '@/i18n';
import { useBackLayer } from '@/lib/useBackLayer';

export default function Modal({ title, children, onClose, compact = false, panel = false, onBack, className = '', bodyClassName = '', bodyRef }: { title: string; children: ReactNode; onClose: () => void | boolean; compact?: boolean; panel?: boolean; onBack?: () => void; className?: string; bodyClassName?: string; bodyRef?: Ref<HTMLDivElement> }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const previousTitle = useRef(title);
  useBackLayer(true, () => { if (onBack) { onBack(); return false; } return onClose(); });
  useEffect(() => {
    const element = dialog.current!;
    const previous = document.activeElement as HTMLElement | null;
    element.showModal();
    (element.querySelector<HTMLElement>('[data-autofocus]') ?? element).focus({ preventScroll: true });
    return () => { element.close(); if (previous?.isConnected) previous.focus({ preventScroll: true }); };
  }, []);
  useEffect(() => {
    if (panel && previousTitle.current !== title && dialog.current?.open) dialog.current.focus({ preventScroll: true });
    previousTitle.current = title;
  }, [panel, title]);
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!panel || !viewport) return;
    const resize = () => {
      const element = dialog.current;
      if (!element) return;
      element.style.height = `${viewport.height}px`;
      element.style.maxHeight = `${viewport.height}px`;
      element.style.top = `${viewport.offsetTop}px`;
    };
    resize();
    viewport.addEventListener('resize', resize);
    viewport.addEventListener('scroll', resize);
    return () => { viewport.removeEventListener('resize', resize); viewport.removeEventListener('scroll', resize); };
  }, [panel]);
  return <dialog ref={dialog} tabIndex={-1} aria-labelledby={titleId} onCancel={event => { event.stopPropagation(); event.preventDefault(); onClose(); }} onKeyDown={event => {
    if (event.key === 'Escape' && !event.defaultPrevented) { event.preventDefault(); event.stopPropagation(); onClose(); return; }
    if (event.key !== 'Tab') return;
    event.stopPropagation();
    const items = [...event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled),a[href],input:not(:disabled),select:not(:disabled),textarea:not(:disabled),[tabindex]')].filter(element => element.tabIndex >= 0 && element.getClientRects().length);
    const first = items[0], last = items.at(-1);
    if (event.shiftKey && (document.activeElement === first || document.activeElement === event.currentTarget)) { event.preventDefault(); last?.focus(); }
    else if (!event.shiftKey && (document.activeElement === last || document.activeElement === event.currentTarget)) { event.preventDefault(); first?.focus(); }
  }} onClick={event => {
    if (event.target !== event.currentTarget) return;
    const box = event.currentTarget.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) onClose();
  }} className={`app-dialog ${panel ? 'is-panel' : compact ? 'is-compact' : ''} ${className}`}>
    <header className="app-dialog-header">{onBack && <button type="button" onClick={onBack} aria-label={t('messengerSettings.back')} className="app-icon-button"><ArrowLeft size={19} /></button>}<h2 id={titleId}>{title}</h2><button type="button" onClick={onClose} aria-label={t('chat.close')} className="app-icon-button"><X size={19} /></button></header>
    <div ref={bodyRef} className={`app-dialog-body ${bodyClassName}`}>{children}</div>
  </dialog>;
}
