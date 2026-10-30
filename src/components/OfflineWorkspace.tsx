import type { ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { NotebookPen, Timer, WifiOff } from 'lucide-react';
import { useAuthStore } from '@/store/useAuthStore';
import { t } from '@/i18n';

export default function OfflineWorkspace({ children }: { children: ReactNode }) {
  const offline = useAuthStore(state => state.offlineSession);
  const initializing = useAuthStore(state => state.isInitializing);
  const { pathname } = useLocation();
  if (!offline) return children;
  const path = pathname.replace(/\/+$/, '') || '/';
  const localTool = ['/app', '/app/norpad', '/app/timer', '/app/messenger', '/chat'].includes(path);
  const sectionHint = path === '/app/ruddy' ? t('offline.aiHint') : t('offline.sectionHint');
  return <div className="flex h-full min-h-0 flex-col">
    <div role="status" className="flex shrink-0 items-center gap-2 border-b border-white/[0.06] px-4 py-2 text-xs leading-5 text-zinc-400">
      <WifiOff size={14} className="shrink-0" aria-hidden="true" /><span className="flex-1">{t('offline.localStatus')}</span>
      <button type="button" disabled={initializing} className="min-h-11 shrink-0 px-2 text-accent-soft" onClick={() => { void useAuthStore.getState().initialize(); }}>{t('offline.reconnect')}</button>
    </div>
    <div className="min-h-0 flex-1">{localTool ? children : <section className="mx-auto flex h-full max-w-md flex-col justify-center px-6 py-10">
      <h1 className="text-xl font-semibold text-zinc-100">{t('offline.title')}</h1>
      <p className="mt-3 text-sm leading-6 text-zinc-400">{t('offline.toolsHint')}</p>
      <div className="mt-6 flex flex-wrap gap-3"><Link to="/app/norpad" className="app-button app-button-primary"><NotebookPen size={17} />NorPad</Link><Link to="/app/timer" className="app-button app-button-secondary"><Timer size={17} />Timer</Link></div>
      <p className="mt-5 text-xs leading-5 text-zinc-500">{sectionHint}</p>
    </section>}</div>
  </div>;
}
