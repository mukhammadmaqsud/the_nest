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
import { watchWritingViewport, type WritingViewport } from '@/lib/writingViewport';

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
  const [viewport, setViewport] = useState<WritingViewport | null>(null);

  useEffect(() => {
    if (writing) return watchWritingViewport(setViewport);
  }, [writing]);
  const keyboard = writing && viewport?.keyboard;

  return (
    <div className={`flex h-[100dvh] w-full overflow-hidden bg-[var(--theme-canvas)] theme-workspace ${writing ? 'app-writing-layout' : ''}`} data-visual-viewport={writing && !!viewport || undefined} data-keyboard={keyboard || undefined} style={writing && viewport ? { height: viewport.height, '--writing-top': `${viewport.top}px` } as React.CSSProperties : undefined}>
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

