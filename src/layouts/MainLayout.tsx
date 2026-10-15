import React, { useState } from 'react';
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
      <main className="min-w-0 flex-1 flex flex-col overflow-hidden pt-[env(safe-area-inset-top)] pb-[calc(4rem+env(safe-area-inset-bottom))] md:pb-0">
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

