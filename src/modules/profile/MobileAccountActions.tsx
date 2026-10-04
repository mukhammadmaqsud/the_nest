import { useState } from 'react';
import { LogOut } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '@/store/useAuthStore';
import { flushWorkspace } from '@/lib/workspaceFlush';
import { t } from '@/i18n';

export default function MobileAccountActions() {
  const logout = useAuthStore(state => state.logout);
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const signOut = async () => {
    setBusy(true); setError('');
    try { await flushWorkspace(); await logout(); navigate('/auth', { replace: true }); }
    catch (failure) { setError(failure instanceof Error ? failure.message : t('Could not sign out. Please retry.')); }
    finally { setBusy(false); }
  };
  return <div className="mt-8 border-t border-white/10 pt-5 md:hidden">
    <button type="button" disabled={busy} onClick={signOut} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl border border-white/10 bg-white/[0.025] px-5 text-sm text-zinc-400 transition-colors active:bg-white/5 disabled:opacity-50"><LogOut size={18} />{t('Sign out')}</button>
    {error && <p role="alert" className="mt-3 text-sm text-red-300">{error}</p>}
  </div>;
}
