import { MessageCircle, NotebookPen, Timer } from 'lucide-react';
import RuddyIcon from '@/components/ui/RuddyIcon';
import { t } from '@/i18n';

export const previewTools = [{ id: 'notes', name: 'NorPad', icon: NotebookPen }, { id: 'timer', name: t('Timer'), icon: Timer }, { id: 'ai', name: 'RuddyAI', icon: RuddyIcon }, { id: 'chat', name: 'Messenger', icon: MessageCircle }] as const;
export type PreviewTool = typeof previewTools[number]['id'];
