import { BookOpen, Bot, Clock3, House, NotebookPen, Timer, UserRound, Users } from 'lucide-react';
import { NavLink } from 'react-router-dom';
import Logo from '@/components/ui/Logo';
import { t } from '@/i18n';
import type { UserRole } from '@/store/useAuthStore';

export default function BottomNav({ role }: { role?: UserRole }) {
  const items = role === 'TEACHER' ? [
    { to: '/teacher', label: t('Dashboard'), icon: House, end: true },
    { to: '/teacher/students', label: t('Manage Students'), icon: Users, upcoming: true },
    { to: '/teacher/courses', label: t('Courses'), icon: BookOpen, upcoming: true },
    { to: '/teacher/profile', label: t('Profile'), icon: UserRound },
  ] : [
    { to: '/app', label: t('Dashboard'), icon: House, end: true },
    { to: '/nestpad', label: 'NestPad', icon: NotebookPen },
    { to: '/timer', label: t('Timer'), icon: Timer },
    { to: '/courses', label: t('Courses'), icon: BookOpen, upcoming: true },
    { to: '/ai-mentor', label: t('AI Mentor'), icon: Bot, upcoming: true },
    { to: '/profile', label: t('Profile'), icon: UserRound },
  ];

  return <nav aria-label={t('Mobile navigation')} className="fixed bottom-0 left-0 right-0 z-50 flex border-t border-white/[0.08] bg-[#101014]/90 theme-chrome pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_32px_#0003] backdrop-blur-xl md:hidden">
    {items.map(({ to, label, icon: Icon, end, upcoming }) => <NavLink key={to} to={to} end={end} aria-label={upcoming ? `${label} · ${t('In development')}` : label} title={upcoming ? `${label} · ${t('In development')}` : label} className={({ isActive }) => `motion-press flex h-[4.5rem] min-w-0 flex-1 flex-col items-center justify-center gap-1.5 px-0.5 text-[10px] font-medium transition-colors duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-accent-soft motion-reduce:transition-none ${isActive ? 'text-accent-soft' : upcoming ? 'text-zinc-500 active:text-zinc-300' : 'text-zinc-400 active:text-zinc-200'}`}>
      {({ isActive }) => <><span className={`relative flex h-8 w-12 items-center justify-center rounded-xl transition-colors ${isActive ? 'bg-accent-muted motion-safe:animate-nav-select' : ''}`}><span aria-hidden="true">{end ? <Logo showText={false} iconClassName="h-7 w-7" /> : <Icon size={22} strokeWidth={isActive ? 2 : 1.7} />}</span>{upcoming && <span aria-hidden="true" className="absolute right-0.5 top-0 rounded-full bg-[#101014] p-0.5 text-zinc-400"><Clock3 size={9} /></span>}</span><span className="max-w-full truncate">{label}</span></>}
    </NavLink>)}
  </nav>;
}
