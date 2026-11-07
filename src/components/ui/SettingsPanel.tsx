import { useEffect, useRef, useState, type ReactNode } from 'react';
import { t } from '@/i18n';
import Modal from './Modal';

/** Shared settings location, focus handling, close/back behavior and surface. */
export default function SettingsPanel({ title, children, onClose, onBack, className = '', bodyClassName = '' }: { title: string; children: ReactNode; onClose: () => void | boolean; onBack?: () => void; className?: string; bodyClassName?: string }) {
  const body = useRef<HTMLDivElement>(null);
  const [pendingLeave, setPendingLeave] = useState<(() => void | boolean) | null>(null);
  const dirty = () => !!body.current?.querySelector('[data-app-unsaved="true"]');
  const saving = () => !!body.current?.querySelector('[data-app-saving="true"]');
  const leave = (action: () => void | boolean) => {
    if (saving()) return false;
    if (dirty()) { setPendingLeave(() => action); return false; }
    return action();
  };
  useEffect(() => {
    const prevent = (event: BeforeUnloadEvent) => {
      if (!body.current?.querySelector('[data-app-unsaved="true"],[data-app-saving="true"]')) return;
      event.preventDefault(); event.returnValue = '';
    };
    window.addEventListener('beforeunload', prevent);
    return () => window.removeEventListener('beforeunload', prevent);
  }, []);
  return <>
    <Modal panel title={title} onClose={() => leave(onClose)} onBack={onBack ? () => leave(onBack) : undefined} className={className} bodyClassName={bodyClassName} bodyRef={body}>{children}</Modal>
    {pendingLeave && <Modal compact title={t('profileSettings.unsaved')} onClose={() => setPendingLeave(null)}>
      <p className="text-sm leading-6 text-zinc-400">{t('profileSettings.leaveHint')}</p>
      <div className="mt-5 flex flex-wrap gap-2">
        <button type="button" data-autofocus className="app-button app-button-primary" onClick={() => setPendingLeave(null)}>{t('profileSettings.keepEditing')}</button>
        <button type="button" className="app-button app-button-secondary" onClick={() => { const action = pendingLeave; setPendingLeave(null); action(); }}>{t('profileSettings.discard')}</button>
      </div>
    </Modal>}
  </>;
}
