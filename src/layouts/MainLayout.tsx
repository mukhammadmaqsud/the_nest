import React, { useEffect, useState } from 'react';
import Sidebar from './Sidebar';
import BottomNav from './BottomNav';
import TimerRuntime from '@/modules/timer/TimerRuntime';
import MiniTimer from '@/modules/timer/MiniTimer';
import { useTimerStore } from '@/store/useTimerStore';
import { useAuthStore } from '@/store/useAuthStore';
import { useLocation } from 'react-router-dom';
import { useOptionalMessenger } from '@/modules/messenger/MessengerContext';
import ProfileCompletionNotice from '@/components/ProfileCompletionNotice';

interface MainLayoutProps {
  children: React.ReactNode;
  activeModule: string;
  onNavigate: (id: string) => void;
}

const MainLayout: React.FC<MainLayoutProps> = ({
  children,
  activeModule,
  onNavigate,
}) => {
  const [collapsed, setCollapsed] = useState(false);
  const { pathname } = useLocation();
  const isRunning = useTimerStore(state => state.isRunning);
  const role = useAuthStore(state => state.user?.role);
  const offline = useAuthStore(state => state.offlineSession);
  const hasUnread = useOptionalMessenger()?.hasUnread ?? false;
  const timerEnabled = role === 'STUDENT';
  const messenger = activeModule === 'messenger' || activeModule === 'teacher-messenger';
  const writing = messenger || activeModule === 'norpad' || activeModule === 'ruddy';
  const [viewport, setViewport] = useState<{ height: number; keyboard: boolean } | null>(null);

  useEffect(() => {
    if (!writing || !window.visualViewport) return;
    const visual = window.visualViewport;
    const resize = () => setViewport({ height: visual.height, keyboard: window.innerHeight - visual.height > 150 });
    resize(); visual.addEventListener('resize', resize);
    return () => visual.removeEventListener('resize', resize);
  }, [writing]);
  const keyboard = writing && viewport?.keyboard;

  return (
    <div className="flex h-[100dvh] w-full overflow-hidden bg-[var(--theme-canvas)] theme-workspace" style={writing && viewport ? { height: viewport.height } : undefined}>
      {timerEnabled && <TimerRuntime />}
      {timerEnabled && isRunning && activeModule !== 'timer' && <MiniTimer onOpen={() => onNavigate('timer')} />}
      {/* ── Sidebar ── */}
      <Sidebar
        activeModule={activeModule}
        onNavigate={onNavigate}
        collapsed={collapsed}
        hasUnread={hasUnread}
        onToggle={() => setCollapsed((c) => !c)}
      />
      <div className={keyboard ? 'hidden md:contents' : 'contents'}><BottomNav role={role} hasUnread={hasUnread} /></div>

      {/* ── Main Content ── */}
      <main className={`min-w-0 flex-1 flex flex-col overflow-hidden pt-[env(safe-area-inset-top)] ${keyboard ? 'pb-[env(safe-area-inset-bottom)]' : 'pb-[calc(4rem+env(safe-area-inset-bottom))]'} md:pb-0`}>
        {!offline && <ProfileCompletionNotice profilePath={role === 'TEACHER' ? '/teacher/profile' : '/profile'} />}
        {/* Content area — each module manages its own padding and scroll */}
        <div className="min-h-0 flex-1 overflow-hidden">
          <div key={pathname} className="h-full min-h-0 min-w-0 motion-safe:animate-page-enter">
            {children}
          </div>
        </div>
      </main>
    </div>
  );
};

export default MainLayout;

