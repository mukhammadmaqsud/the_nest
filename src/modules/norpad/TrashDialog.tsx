import { useCallback, useEffect, useRef, useState } from 'react';
import { FileText, LoaderCircle, NotebookPen, RotateCcw, Trash2 } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { flushWorkspace } from '@/lib/workspaceFlush';
import { useAuthStore } from '@/store/useAuthStore';
import { formatDate, t } from '@/i18n';
import Modal from '@/components/ui/Modal';
import { type TrashItem, type TrashPage } from './trash';

export default function TrashDialog({ onClose }: { onClose: () => void }) {
  const offline = useAuthStore(state => state.offlineSession);
  const [page, setPage] = useState<TrashPage | null>(null);
  const [loading, setLoading] = useState(!offline);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [discard, setDiscard] = useState<TrashItem | 'all' | null>(null);
  const alive = useRef(true);
  const owner = useRef(useAuthStore.getState().user?.id);
  const current = useCallback(() => alive.current && owner.current === useAuthStore.getState().user?.id, []);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const load = useCallback((before?: number) => (before ? Promise.resolve() : flushWorkspace(true))
    .then(() => {
      if (!current()) throw new ApiError('Session changed.', 401);
      return api<TrashPage>(`/norpad/trash/${before ? `?before=${before}` : ''}`);
    })
    .then(result => { if (current()) { setPage(previous => before && previous ? { ...result, items: [...previous.items, ...result.items] } : result); setError(''); } })
    .catch(failure => { if (current()) setError(failure instanceof ApiError && failure.status === 0 ? t('norpad.trashOffline') : failure instanceof Error ? failure.message : t('norpad.trashError')); })
    .finally(() => { if (current()) setLoading(false); }), [current]);
  useEffect(() => { if (!offline) void load(); }, [load, offline]);
  const act = async (entry: TrashItem | 'all', permanent: boolean) => {
    if (!page || busy || offline || !current()) return;
    setBusy(true); setMessage(''); setError('');
    try {
      await api(`/norpad/trash/${entry === 'all' ? 'empty' : entry.id}/`, { method: permanent ? 'DELETE' : 'POST', body: JSON.stringify({ revision: page.revision }) });
      if (!current()) return;
      setDiscard(null);
      await load();
      if (current()) setMessage(t(entry === 'all' ? 'norpad.trashCleared' : permanent ? 'norpad.discarded' : 'norpad.restored'));
    } catch (failure) {
      if (!current()) return;
      if (failure instanceof ApiError && [404, 409].includes(failure.status)) { setDiscard(null); await load(); }
      if (current()) setError(failure instanceof Error ? failure.message : t('norpad.trashError'));
    } finally { if (current()) setBusy(false); }
  };
  return <Modal compact title={t('norpad.trash')} onClose={() => busy ? false : onClose()}>
    <div className="norpad-trash-intro"><p>{t('norpad.trashHint')}</p>{page && <span>{page.count}</span>}</div>
    {offline && <p role="status" className="norpad-trash-status">{t('norpad.trashOffline')}</p>}
    <button type="button" disabled={offline || !page?.count || loading || busy} className="app-button app-button-secondary norpad-empty-trash" onClick={() => setDiscard('all')}><Trash2 size={16} />{t('norpad.emptyTrash')}</button>
    {!offline && error && <div role="alert" className="norpad-trash-status is-error"><p>{error}</p><button disabled={loading || busy} onClick={() => { setLoading(true); void load(); }}>{t('Retry')}</button></div>}
    {message && <p role="status" className="norpad-trash-status">{message}</p>}
    {!offline && loading && !page ? <div className="norpad-trash-empty" role="status"><LoaderCircle size={22} className="motion-safe:animate-spin" />{t('norpad.trashLoading')}</div> : page?.items.length === 0 ? <div className="norpad-trash-empty"><Trash2 size={28} /><p>{t('norpad.trashEmpty')}</p></div> : <div className="norpad-trash-items">{page?.items.map(entry => <div className="norpad-trash-item" key={entry.id}>
      {entry.kind === 'NOTEBOOK' ? <NotebookPen size={17} /> : <FileText size={17} />}<div><strong title={entry.title}>{entry.title || t('Untitled')}</strong><small>{t(entry.kind === 'NOTEBOOK' ? 'norpad.notebook' : 'norpad.page')} · {formatDate(entry.deletedAt, { day: '2-digit', month: '2-digit', year: 'numeric' })}</small></div>
      <button disabled={offline || busy || loading} type="button" className="app-icon-button" aria-label={t('norpad.restoreName', { name: entry.title || t('Untitled') })} title={t('norpad.restore')} onClick={() => { void act(entry, false); }}><RotateCcw size={17} /></button>
      <button disabled={offline || busy || loading} type="button" className="app-icon-button is-danger" aria-label={t('norpad.discardName', { name: entry.title || t('Untitled') })} title={t('norpad.discard')} onClick={() => setDiscard(entry)}><Trash2 size={16} /></button>
    </div>)}</div>}
    {page?.next && <button disabled={offline || loading || busy} className="app-button app-button-secondary mt-3 w-full" onClick={() => { setLoading(true); void load(page.next!); }}>{loading && <LoaderCircle size={15} className="motion-safe:animate-spin" />}{t('norpad.loadMore')}</button>}
    {discard && <Modal compact title={t(discard === 'all' ? 'norpad.emptyTrash' : 'norpad.discard')} onClose={() => busy ? false : setDiscard(null)}><p className="break-words text-sm font-medium">{discard === 'all' ? t('norpad.trashCount', { count: page?.count ?? 0 }) : discard.title || t('Untitled')}</p><p className="mt-3 text-sm leading-6 text-zinc-400">{t(discard === 'all' ? 'norpad.emptyTrashHint' : 'norpad.discardHint')}</p><div className="mt-5 flex justify-end gap-2"><button data-autofocus disabled={busy} className="app-button app-button-secondary" onClick={() => setDiscard(null)}>{t('Cancel')}</button><button disabled={busy} className="app-button bg-red-500/15 text-red-300" onClick={() => { void act(discard, true); }}>{busy && <LoaderCircle size={15} className="motion-safe:animate-spin" />}{t('norpad.discard')}</button></div></Modal>}
  </Modal>;
}
