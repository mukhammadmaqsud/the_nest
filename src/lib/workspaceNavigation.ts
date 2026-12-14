import { BookOpenCheck, House, LayoutGrid, MessageCircle, NotebookPen, Store, Timer, Users } from 'lucide-react';
import RuddyIcon from '@/components/ui/RuddyIcon';
import type { LucideIcon } from 'lucide-react';
import { t } from '@/i18n';
import type { UserRole } from '@/store/useAuthStore';

export interface WorkspaceNavItem {
  id: string;
  to: string;
  label: string;
  icon: LucideIcon;
  end?: boolean;
  upcoming?: boolean;
}

const studentItems: WorkspaceNavItem[] = [
  { id: 'dashboard', to: '/app', label: t('Dashboard'), icon: House, end: true },
  { id: 'norpad', to: '/app/norpad', label: 'NorPad', icon: NotebookPen },
  { id: 'timer', to: '/app/timer', label: t('Timer'), icon: Timer },
  { id: 'workspace', to: '/app/workspace', label: t('Workspace'), icon: LayoutGrid },
  { id: 'messenger', to: '/app/messenger', label: t('Messenger'), icon: MessageCircle },
  { id: 'marketplace', to: '/app/marketplace', label: t('Marketplace'), icon: Store },
  { id: 'ruddy', to: '/app/ruddy', label: 'RuddyAI', icon: RuddyIcon },
];

const teacherItems: WorkspaceNavItem[] = [
  { id: 'teacher-dashboard', to: '/teacher', label: t('Workspace'), icon: House, end: true },
  { id: 'students', to: '/teacher/students', label: t('Manage Students'), icon: Users, upcoming: true },
  { id: 'course-creator', to: '/teacher/courses', label: t('Course Creator'), icon: BookOpenCheck },
  { id: 'teacher-messenger', to: '/teacher/messenger', label: t('Messenger'), icon: MessageCircle },
];

export const workspaceNavigation = (role?: UserRole, options: { buildNotice?: boolean } = {}): readonly WorkspaceNavItem[] => {
  if (role === 'TEACHER') return teacherItems;
  return options.buildNotice ? studentItems.filter(item => item.id !== 'workspace' && item.id !== 'marketplace') : studentItems;
};
