import React, { useState } from 'react';
import { t } from '@/i18n';
import Sidebar from './Sidebar';
import BottomNav from './BottomNav';
import TimerRuntime from '@/modules/timer/TimerRuntime';
import MiniTimer from '@/modules/timer/MiniTimer';
import { useTimerStore } from '@/store/useTimerStore';
import { useAuthStore } from '@/store/useAuthStore';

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
  const isRunning = useTimerStore(state => state.isRunning);
  const role = useAuthStore(state => state.user?.role);
  const timerEnabled = role === 'STUDENT';

  return (
    <div className="flex h-[100dvh] w-full overflow-hidden bg-[#0a0a0a]">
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
        <header className="flex-shrink-0 h-14 flex items-center px-6 border-b border-white/[0.06] bg-[#0a0a0a]">
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-zinc-500 uppercase tracking-widest">
              {{ dashboard: t('Dashboard'), nestpad: 'NestPad', timer: t('Timer'), courses: t('Courses'), 'ai-mentor': t('AI Mentor'), profile: t('Profile'), 'teacher-profile': t('Profile'), 'teacher-dashboard': t('Teacher workspace'), students: t('Manage Students'), 'course-creator': t('Course Creator') }[activeModule] ?? t('Workspace')}
            </span>
          </div>
        </header>

        {/* Content area — each module manages its own padding and scroll */}
        <div className="min-h-0 flex-1 overflow-hidden">
          {children}
        </div>
      </main>
    </div>
  );
};

export default MainLayout;

