import { useEffect, useState } from 'react';
import { ArrowLeft, Download } from 'lucide-react';
import { Link, Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom';
import { t } from '@/i18n';
import { clearChatReturn, pendingChatReturn, rememberChatReturn } from '@/lib/chatReturn';
import { useAuthStore } from '@/store/useAuthStore';
import WorkspaceSync from '@/components/WorkspaceSync';
import AuthPage from '@/modules/auth/AuthPage';
import ProfilePage from '@/modules/profile/ProfilePage';
import SharedProfilePage from '@/modules/profile/SharedProfilePage';
import AccountActions from '@/modules/profile/AccountActions';
import MessengerPage from './MessengerPage';

interface InstallPrompt extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }

function ChatProfile() {
  const { nickname } = useParams();
  const ownNickname = useAuthStore(state => state.user?.profile.nickname);
  return nickname === ownNickname ? <Navigate to="/chat/profile" replace /> : <SharedProfilePage key={nickname} />;
}

export default function StandaloneMessenger() {
  const user = useAuthStore(state => state.user);
  const { pathname } = useLocation();
  const home = pathname === '/chat' || pathname === '/chat/';
  const [viewportHeight, setViewportHeight] = useState<number>();
  const [install, setInstall] = useState<InstallPrompt | null>(null);
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport || !home) return;
    const resize = () => setViewportHeight(viewport.height);
    resize(); viewport.addEventListener('resize', resize);
    return () => viewport.removeEventListener('resize', resize);
  }, [home]);
  useEffect(() => {
    if (!user) rememberChatReturn(pathname);
    else if (!user.profile.onboardingComplete) { if (!pendingChatReturn()) rememberChatReturn('/chat'); }
    else clearChatReturn();
  }, [pathname, user]);
  useEffect(() => {
    const offer = (event: Event) => { event.preventDefault(); setInstall(event as InstallPrompt); };
    const installed = () => setInstall(null);
    window.addEventListener('beforeinstallprompt', offer);
    window.addEventListener('appinstalled', installed);
    if ('serviceWorker' in navigator) void navigator.serviceWorker.register('/messenger-sw.js', { scope: '/chat', updateViaCache: 'none' }).catch(() => {});
    return () => { window.removeEventListener('beforeinstallprompt', offer); window.removeEventListener('appinstalled', installed); };
  }, []);
  if (!user) return <AuthPage />;
  if (!user.profile.onboardingComplete && pathname !== '/chat/profile') return <Navigate to="/chat/profile" replace />;
  const installApp = install ? () => { const prompt = install; setInstall(null); void prompt.prompt().catch(() => setInstall(prompt)); } : undefined;
  return <WorkspaceSync><div className="flex h-full min-h-0 flex-col bg-[var(--theme-canvas)] text-zinc-100" style={home ? { height: viewportHeight, paddingTop: 'env(safe-area-inset-top)' } : undefined}>
    {!home && <header className="flex min-h-14 shrink-0 items-center gap-3 border-b border-white/[0.07] bg-[#101012] px-4 pt-[env(safe-area-inset-top)]"><Link to="/chat" className="flex min-h-11 items-center gap-2 text-xs text-zinc-400"><ArrowLeft size={17} />{t('Messenger')}</Link><span className="min-w-0 flex-1 truncate text-center text-xs text-zinc-500">AnorDesk Messenger</span>{installApp && <button className="flex min-h-11 items-center gap-2 rounded-xl px-3 text-xs text-accent-soft" onClick={installApp}><Download size={16} />{t('chat.install')}</button>}<AccountActions compact />
    </header>}
    <div className="min-h-0 flex-1 pb-[env(safe-area-inset-bottom)]"><Routes>
      <Route index element={<MessengerPage standalone onInstall={installApp} />} />
      <Route path="profile" element={<ProfilePage />} />
      <Route path="u/:nickname" element={<ChatProfile />} />
      <Route path="*" element={<Navigate to="/chat" replace />} />
    </Routes></div>
  </div></WorkspaceSync>;
}
