import { useState } from 'react';
import { LogOut } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuthStore } from '@/store/useAuthStore';
import { flushWorkspace } from '@/lib/workspaceFlush';
import { t } from '@/i18n';

export default function AccountActions({ compact = false, onSignOutRequested }: { compact?: boolean; onSignOutRequested?: (signOut: () => Promise<void>) => void }) {
  const logout = useAuthStore(state => state.logout);
  const navigate = useNavigate();
  const standalone = useLocation().pathname.startsWith('/chat');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const signOut = async () => {
    setBusy(true); setError('');
    try { await flushWorkspace(); await logout(); navigate(standalone ? '/chat' : '/auth', { replace: true }); }
    catch (failure) { setError(failure instanceof Error ? failure.message : t('Could not sign out. Please retry.')); }
    finally { setBusy(false); }
  };
  return <div className={compact ? 'relative shrink-0' : 'border-t border-white/10 pt-5'}>
    <button type="button" disabled={busy} aria-busy={busy} onClick={() => { if (onSignOutRequested) onSignOutRequested(signOut); else void signOut(); }} aria-label={t('Sign out')} title={compact ? t('Sign out') : undefined} className={compact ? 'app-icon-button disabled:opacity-50' : 'app-button app-button-secondary w-full'}><LogOut size={18} />{!compact && t('Sign out')}</button>
    {error && <p role="alert" className={compact ? 'absolute bottom-full left-0 z-50 mb-2 w-52 rounded-xl border border-rose-300/20 bg-zinc-900 p-3 text-xs leading-5 text-rose-200 shadow-xl' : 'mt-3 text-sm text-red-300'}>{error}</p>}
  </div>;
}
