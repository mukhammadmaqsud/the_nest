import { BookOpenCheck, House, MessageCircle, NotebookPen, Timer, Users } from 'lucide-react';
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
  { id: 'dashboard', to: '/app', label: t('Workspace'), icon: House, end: true },
  { id: 'norpad', to: '/norpad', label: 'NorPad', icon: NotebookPen },
  { id: 'timer', to: '/timer', label: t('Timer'), icon: Timer },
  { id: 'messenger', to: '/messenger', label: t('Messenger'), icon: MessageCircle },
];

const teacherItems: WorkspaceNavItem[] = [
  { id: 'teacher-dashboard', to: '/teacher', label: t('Workspace'), icon: House, end: true },
  { id: 'students', to: '/teacher/students', label: t('Manage Students'), icon: Users, upcoming: true },
  { id: 'course-creator', to: '/teacher/courses', label: t('Course Creator'), icon: BookOpenCheck, upcoming: true },
  { id: 'teacher-messenger', to: '/teacher/messenger', label: t('Messenger'), icon: MessageCircle },
];

export const workspaceNavigation = (role?: UserRole): readonly WorkspaceNavItem[] => role === 'TEACHER' ? teacherItems : studentItems;
