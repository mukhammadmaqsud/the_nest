import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { ArrowLeft, X } from 'lucide-react';
import { t } from '@/i18n';
import { useBackLayer } from '@/lib/useBackLayer';

// This panel belongs to Messenger. A non-modal dialog keeps the platform
// navigation usable and avoids the viewport-wide backdrop of showModal().
export default function MessengerDrawer({ children, onClose, open = true, title = t('chat.navigation'), onBack, page = 'menu' }: { children: ReactNode; onClose: () => void; open?: boolean; title?: string; onBack?: (page?: 'menu' | 'settings') => void; page?: string }) {
  const layer = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const close = useRef(onClose);
  const titleId = useId();
  const [present, setPresent] = useState(open);
  useBackLayer(open, onClose, 20);
  useBackLayer(open && page !== 'menu', () => onBack?.('menu'), 30);
  useBackLayer(open && page !== 'menu' && page !== 'settings', () => onBack?.('settings'), 40);
  useEffect(() => { close.current = onClose; }, [onClose]);
  useEffect(() => {
    if (open) {
      if (present) return;
      const frame = window.requestAnimationFrame(() => setPresent(true));
      return () => window.cancelAnimationFrame(frame);
    }
    if (!present) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches || layer.current?.closest('[data-chat-motion="reduced"]');
    const timer = window.setTimeout(() => setPresent(false), reduced ? 0 : 200);
    return () => window.clearTimeout(timer);
  }, [open, present]);
  useEffect(() => {
    if (!present) return;
    const element = dialog.current!;
    const surface = layer.current!;
    const previous = document.activeElement as HTMLElement | null;
    element.show();
    element.focus({ preventScroll: true });
    return () => {
      const restore = surface.contains(document.activeElement) || document.activeElement === document.body;
      element.close();
      if (restore && previous?.isConnected) previous.focus({ preventScroll: true });
    };
  }, [present]);
  useEffect(() => {
    if (!present || !open) return;
    const surface = layer.current!;
    const leave = (event: FocusEvent) => {
      if (event.target instanceof Node && !surface.contains(event.target)) close.current();
    };
    document.addEventListener('focusin', leave);
    return () => {
      document.removeEventListener('focusin', leave);
    };
  }, [present, open]);
  useEffect(() => {
    if (present && open) dialog.current?.focus({ preventScroll: true });
  }, [page, present, open]);
  if (!present) return null;
  return <div ref={layer} className={`chat-navigation-layer ${page !== 'menu' ? 'is-settings-layer' : ''}`} data-state={open ? 'open' : 'closing'}>
    <button type="button" className="chat-navigation-scrim" aria-hidden="true" tabIndex={-1} onClick={onClose} />
    <dialog ref={dialog} tabIndex={-1} aria-labelledby={titleId} aria-modal="false" className={`chat-navigation-dialog ${page === 'menu' ? '' : page === 'settings' ? 'is-settings is-settings-home' : 'is-settings'}`}>
      <header>{onBack && <button type="button" aria-label={t('messengerSettings.back')} onClick={() => onBack()}><ArrowLeft size={19} /></button>}<h2 id={titleId}>{title}</h2><button type="button" aria-label={t('chat.close')} onClick={onClose}><X size={20} /></button></header>
      <div key={page} className="chat-navigation-content">{children}</div>
    </dialog>
  </div>;
}
