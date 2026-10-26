import { BookOpen, GraduationCap, MessageCircle, NotebookPen, Timer } from 'lucide-react';
import RuddyIcon from '@/components/ui/RuddyIcon';

export const landingTools = [
  { id: 'notes', name: 'NorPad', icon: NotebookPen, media: 'norpad', description: 'landing.tools.notes' },
  { id: 'timer', name: 'Timer', icon: Timer, media: 'timer', description: 'landing.tools.timer' },
  { id: 'ai', name: 'RuddyAI', icon: RuddyIcon, media: 'ruddy', description: 'landing.tools.ai' },
  { id: 'chat', name: 'Messenger', icon: MessageCircle, media: 'messenger', description: 'landing.tools.chat' },
  { id: 'courses', name: 'landing.new.courses', icon: BookOpen, media: 'courses', description: 'landing.new.coursesCopy' },
] as const;

export const mentorIcon = GraduationCap;
