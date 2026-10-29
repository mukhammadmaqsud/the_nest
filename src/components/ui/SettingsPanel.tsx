import type { ReactNode } from 'react';
import Modal from './Modal';

/** Shared settings location, focus handling, close/back behavior and surface. */
export default function SettingsPanel({ title, children, onClose, onBack, className = '', bodyClassName = '' }: { title: string; children: ReactNode; onClose: () => void | boolean; onBack?: () => void; className?: string; bodyClassName?: string }) {
  return <Modal panel title={title} onClose={onClose} onBack={onBack} className={className} bodyClassName={bodyClassName}>{children}</Modal>;
}
