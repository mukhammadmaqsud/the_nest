import { useState } from 'react';
import { LoaderCircle, LogOut } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuthStore } from '@/store/useAuthStore';
import { flushWorkspace } from '@/lib/workspaceFlush';
import { t } from '@/i18n';
import Modal from '@/components/ui/Modal';

export default function AccountActions({ compact = false, disabled = false, warning }: {
  compact?: boolean; disabled?: boolean; warning?: string;
}) {
  const logout = useAuthStore(state => state.logout);
  const navigate = useNavigate();
  const standalone = useLocation().pathname.startsWith('/chat');
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const close = () => { if (busy) return false; setConfirming(false); setError(''); };
  const signOut = async () => {
    if (busy || disabled) return;
    setBusy(true); setError('');
    try { await flushWorkspace(); await logout(); navigate(standalone ? '/chat' : '/auth', { replace: true }); }
    catch (failure) { setError(failure instanceof Error ? failure.message : t('Could not sign out. Please retry.')); }
    finally { setBusy(false); }
  };
  return <div className={compact ? 'relative shrink-0' : 'border-t border-white/10 pt-5'}>
    <button type="button" disabled={busy || disabled} aria-busy={busy} onClick={() => { setError(''); setConfirming(true); }} aria-label={t('Sign out')} title={compact ? t('Sign out') : undefined} className={compact ? 'app-icon-button disabled:opacity-50' : 'app-button app-button-secondary w-full'}><LogOut size={18} />{!compact && t('Sign out')}</button>
    {confirming && <Modal compact title={t('account.signOutTitle')} onClose={close}>
      <p className="text-sm leading-6 text-zinc-400">{warning || t('account.signOutHint')}</p>
      {error && <p role="alert" className="mt-3 text-sm leading-6 text-rose-300">{error}</p>}
      <div className="mt-5 flex justify-end gap-2"><button type="button" data-autofocus disabled={busy} className="app-button app-button-secondary" onClick={close}>{t('Cancel')}</button><button type="button" disabled={busy || disabled} aria-busy={busy} className="app-button app-button-primary" onClick={() => void signOut()}>{busy ? <LoaderCircle size={16} className="motion-safe:animate-spin" /> : <LogOut size={16} />}{t('Sign out')}</button></div>
    </Modal>}
  </div>;
}
