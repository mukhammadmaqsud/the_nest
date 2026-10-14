import { Heart } from 'lucide-react';
import { useThemeStore } from '@/store/useThemeStore';
import React, { useState } from 'react';
import { t } from '@/i18n';
import Sidebar from './Sidebar';
import BottomNav from './BottomNav';
import TimerRuntime from '@/modules/timer/TimerRuntime';
import MiniTimer from '@/modules/timer/MiniTimer';
import { useTimerStore } from '@/store/useTimerStore';
import { useAuthStore } from '@/store/useAuthStore';
import { useLocation } from 'react-router-dom';

interface MainLayoutProps {
  children: React.ReactNode;
  activeModule: string;
  onNavigate: (id: string) => void;
}

const routeOrder = (path: string) => {
  const paths = path.startsWith('/teacher')
    ? ['/teacher', '/teacher/students', '/teacher/courses', '/teacher/profile']
    : ['/app', '/norpad', '/timer', '/courses', '/ai-mentor', '/profile'];
  return paths.indexOf(path);
};

const MainLayout: React.FC<MainLayoutProps> = ({
  children,
  activeModule,
  onNavigate,
}) => {
  const [collapsed, setCollapsed] = useState(false);
  const { pathname } = useLocation();
  const [motion, setMotion] = useState({ path: pathname, entrance: 'motion-safe:animate-page-enter' });
  let entrance = motion.entrance;
  if (motion.path !== pathname) {
    const previousIndex = routeOrder(motion.path);
    const nextIndex = routeOrder(pathname);
    entrance = nextIndex < 0 || previousIndex < 0
      ? 'motion-safe:animate-page-enter'
      : nextIndex >= previousIndex ? 'motion-safe:animate-page-forward' : 'motion-safe:animate-page-back';
    // Keep one entrance per navigation; timer updates cannot restart it.
    setMotion({ path: pathname, entrance });
  }
  const accentKey = useThemeStore(state => state.accentKey);
  const isRunning = useTimerStore(state => state.isRunning);
  const role = useAuthStore(state => state.user?.role);
  const timerEnabled = role === 'STUDENT';

  return (
    <div className="flex h-[100dvh] w-full overflow-hidden bg-[var(--theme-canvas)] theme-workspace">
      {timerEnabled && <TimerRuntime />}
      {timerEnabled && isRunning && activeModule !== 'timer' && <MiniTimer onOpen={() => onNavigate('timer')} />}
      {/* ── Sidebar ── */}
      <Sidebar
        activeModule={activeModule}
        onNavigate={onNavigate}
        collapsed={collapsed}
        onToggle={() => setCollapsed((c) => !c)}
      />
      <BottomNav role={role} />

      {/* ── Main Content ── */}
      <main className="min-w-0 flex-1 flex flex-col overflow-hidden pb-[calc(4.5rem+env(safe-area-inset-bottom))] md:pb-0">
        {/* Top bar */}
        <header className="relative flex-shrink-0 h-16 flex items-center px-6 border-b border-[var(--accent-border)] bg-[var(--theme-canvas)] theme-chrome">
          <div className="flex items-center gap-3"><span aria-hidden="true" className="h-5 w-1 rounded-full bg-accent shadow-[0_0_12px_var(--accent-glow)]" />
            <span className="text-sm font-semibold text-accent-soft tracking-wide">
              {{ dashboard: t('Dashboard'), norpad: 'NorPad', timer: t('Timer'), courses: t('Courses'), 'ai-mentor': t('AI Mentor'), profile: t('Profile'), 'teacher-profile': t('Profile'), 'teacher-dashboard': t('Teacher workspace'), students: t('Manage Students'), 'course-creator': t('Course Creator') }[activeModule] ?? t('Workspace')}
            </span>
          </div>
          {accentKey === 'rose' && <div aria-hidden="true" className="ml-auto flex items-center gap-3 text-pink-200/25"><Heart size={13} fill="currentColor" /><Heart size={20} fill="currentColor" /><Heart size={13} fill="currentColor" /></div>}
        </header>

        {/* Content area — each module manages its own padding and scroll */}
        <div className="min-h-0 flex-1 overflow-hidden">
          <div key={pathname} className={`h-full min-h-0 min-w-0 ${entrance}`}>
            {children}
          </div>
        </div>
      </main>
    </div>
  );
};

export default MainLayout;

