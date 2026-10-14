import { useEffect } from 'react';
import { create } from 'zustand';
import { Cloud, RefreshCw } from 'lucide-react';
import { t, formatDate } from '@/i18n';
import { api, ApiError } from '@/lib/api';
import { flushWorkspace } from '@/lib/workspaceFlush';
import { useAuthStore } from '@/store/useAuthStore';

type DriveStatus = { enabled: boolean; connected: boolean; revision: number | null; backedUpAt: string | null };
const useDrive = create<DriveStatus & { owner: string | null; busy: boolean; error: boolean }>(() => ({ enabled: false, connected: false, revision: null, backedUpAt: null, owner: null, busy: false, error: false }));
async function backup(owner: string) {
  if (useDrive.getState().busy || useDrive.getState().owner !== owner) return;
  useDrive.setState({ busy: true, error: false });
  try {
    await flushWorkspace();
    if (useDrive.getState().owner !== owner) return;
    const result = await api<{ revision: number; backedUpAt: string }>('/drive/backup/', { method: 'POST' });
    if (useDrive.getState().owner === owner) useDrive.setState({ ...result, connected: true });
  } catch (error) {
    if (useDrive.getState().owner === owner) useDrive.setState({ error: true, ...(error instanceof ApiError && error.status === 409 ? { connected: false } : {}) });
  } finally { if (useDrive.getState().owner === owner) useDrive.setState({ busy: false }); }
}
export function GoogleDriveRuntime({ userId }: { userId: string }) {
  useEffect(() => {
    let alive = true;
    useDrive.setState({ owner: userId, enabled: false, connected: false, revision: null, backedUpAt: null, error: false, busy: false });
    const refresh = async () => {
      try {
        const status = await api<DriveStatus>('/drive/status/');
        if (!alive) return;
        useDrive.setState(status);
        if (status.connected) await backup(userId);
      } catch { if (alive) useDrive.setState({ error: true }); }
    };
    void refresh();
    const timer = setInterval(() => { if (alive && useDrive.getState().connected) void backup(userId); }, 60_000);
    return () => { alive = false; clearInterval(timer); if (useDrive.getState().owner === userId) useDrive.setState({ owner: null }); };
  }, [userId]);
  return null;
}
export default function GoogleDriveBackup() {
  const user = useAuthStore(state => state.user);
  const drive = useDrive();
  if (!drive.enabled || !user || drive.owner !== user.id) return null;
  return <section className="rounded-2xl border border-white/10 bg-white/[0.025] p-5 sm:p-6">
    <h2 className="flex items-center gap-2 text-lg font-medium text-zinc-100"><Cloud size={20} className="text-accent-soft" />Google Drive</h2>
    <p className="mt-2 text-sm leading-6 text-zinc-400">{t('Your workspace syncs across devices. A private copy is backed up to Google Drive every minute.')}</p>
    <p role="status" className="mt-3 text-xs text-zinc-500">{drive.error ? t('Drive backup needs attention. Your notes remain saved on AnorDesk.') : drive.backedUpAt ? `${t('Last backup')}: ${formatDate(drive.backedUpAt, { dateStyle: 'short', timeStyle: 'short' })}` : drive.connected ? t('Preparing your Drive backup…') : t('Allow Google Drive access to enable backups.')}</p>
    {drive.connected ? <button disabled={drive.busy} onClick={() => void backup(user.id)} className="mt-4 flex min-h-11 items-center gap-2 rounded-xl bg-accent-muted px-4 py-2 text-sm text-accent-soft disabled:opacity-50"><RefreshCw size={15} className={drive.busy ? 'motion-safe:animate-spin' : ''} />{drive.busy ? t('Saving…') : t('Back up now')}</button> : <a href={`/api/auth/google/start/?role=${user.role}`} className="mt-4 inline-flex min-h-11 items-center rounded-xl bg-accent-muted px-4 py-2 text-sm text-accent-soft">{t('Connect Google Drive')}</a>}
  </section>;
}
