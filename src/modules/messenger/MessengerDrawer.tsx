import { useEffect, useId, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { t } from '@/i18n';

// This panel belongs to Messenger. A non-modal dialog keeps the platform
// navigation usable and avoids the viewport-wide backdrop of showModal().
export default function MessengerDrawer({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  const layer = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const close = useRef(onClose);
  const titleId = useId();
  useEffect(() => { close.current = onClose; }, [onClose]);
  useEffect(() => {
    const element = dialog.current!;
    const surface = layer.current!;
    const previous = document.activeElement as HTMLElement | null;
    element.show();
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      event.preventDefault(); close.current();
    };
    const leave = (event: FocusEvent) => {
      if (event.target instanceof Node && !surface.contains(event.target)) close.current();
    };
    document.addEventListener('keydown', escape);
    document.addEventListener('focusin', leave);
    return () => {
      document.removeEventListener('keydown', escape);
      document.removeEventListener('focusin', leave);
      const restore = surface.contains(document.activeElement) || document.activeElement === document.body;
      element.close();
      if (restore && previous?.isConnected) previous.focus({ preventScroll: true });
    };
  }, []);
  return <div ref={layer} className="chat-navigation-layer">
    <button type="button" className="chat-navigation-scrim" aria-hidden="true" tabIndex={-1} onClick={onClose} />
    <dialog ref={dialog} aria-labelledby={titleId} aria-modal="false" className="chat-navigation-dialog">
      <header><h2 id={titleId}>{t('chat.navigation')}</h2><button type="button" aria-label={t('chat.close')} onClick={onClose}><X size={21} /></button></header>
      <div className="chat-navigation-content">{children}</div>
    </dialog>
  </div>;
}
