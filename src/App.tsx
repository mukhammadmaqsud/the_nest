import React, { useState } from 'react';
import MainLayout from './layouts/MainLayout';
import Dashboard from './modules/dashboard/Dashboard';
import NestPad   from './modules/nestpad/NestPad';
import Timer     from './modules/timer/Timer';

// ── Placeholder modules ────────────────────────────────────────────────────

const Placeholder: React.FC<{ name: string }> = ({ name }) => (
  <div className="flex flex-col items-center justify-center h-full gap-4 text-center p-6">
    <div className="w-16 h-16 rounded-2xl bg-accent-muted border border-accent flex items-center justify-center glow-accent-sm">
      <span className="text-2xl">🚧</span>
    </div>
    <h2 className="text-xl font-bold text-zinc-200">{name}</h2>
    <p className="text-sm text-zinc-500 max-w-sm">
      This module is coming soon. It will be a fully independent micro-app
      within The Nest workspace.
    </p>
  </div>
);

// ── Module registry ────────────────────────────────────────────────────────

type ModuleId = 'dashboard' | 'nestpad' | 'timer' | 'courses' | 'ai-mentor';

const MODULE_MAP: Record<ModuleId, React.ReactNode> = {
  dashboard:   <Dashboard />,
  nestpad:     <NestPad />,
  timer:       <Timer />,
  courses:     <Placeholder name="Courses" />,
  'ai-mentor': <Placeholder name="AI Mentor" />,
};

// ── App ─────────────────────────────────────────────────────────────────────

const App: React.FC = () => {
  const [activeModule, setActiveModule] = useState<ModuleId>('dashboard');

  return (
    <MainLayout activeModule={activeModule} onNavigate={(id) => setActiveModule(id as ModuleId)}>
      {MODULE_MAP[activeModule]}
    </MainLayout>
  );
};

export default App;
