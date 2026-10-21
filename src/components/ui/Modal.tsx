import { useEffect, useId, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { t } from '@/i18n';

export default function Modal({ title, children, onClose, placement = 'center' }: { title: string; children: ReactNode; onClose: () => void; placement?: 'center' | 'drawer' }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const element = dialog.current!;
    const previous = document.activeElement as HTMLElement | null;
    element.showModal();
    return () => { element.close(); if (previous?.isConnected) previous.focus({ preventScroll: true }); };
  }, []);
  return <dialog ref={dialog} aria-labelledby={titleId} onCancel={event => { event.stopPropagation(); event.preventDefault(); onClose(); }} onKeyDown={event => {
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
  }} className={`${placement === 'drawer' ? 'chat-navigation-dialog fixed inset-y-0 left-0 m-0 h-[100dvh] max-h-[100dvh] w-[calc(100%-24px)] max-w-[340px] rounded-r-3xl' : 'fixed inset-0 m-auto max-h-[85dvh] w-[calc(100%-32px)] max-w-lg rounded-3xl'} overflow-y-auto overscroll-contain border border-white/10 bg-[#1b1b20] p-0 text-zinc-100 shadow-2xl backdrop:bg-black/70 backdrop:backdrop-blur-sm`}>
    <header className="sticky top-0 z-10 flex items-center justify-between gap-4 border-b border-white/[0.06] bg-[#1b1b20] px-5 py-4 sm:px-6"><h2 id={titleId} className="text-base font-semibold">{title}</h2><button type="button" onClick={onClose} aria-label={t('chat.close')} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-zinc-400 hover:bg-white/5 hover:text-white"><X size={21} /></button></header>
    <div className={placement === 'drawer' ? 'chat-navigation-content' : 'p-5 sm:p-6'}>{children}</div>
  </dialog>;
}
