import { useState } from 'react';
import { LoaderCircle, MessageSquare, MoreHorizontal, Pencil, Plus, Trash2, X } from 'lucide-react';
import { formatDate, t } from '@/i18n';
import { useRubyStore } from '@/store/useRubyStore';
import Modal from '@/components/ui/Modal';
import EditorPopover from '../norpad/EditorPopover';
import type { RubyConversation } from './ruby';

export default function History({ visible, onClose, onNew, onSelect }: { visible: boolean; onClose: () => void; onNew: () => void; onSelect: (id: string) => void }) {
  const { conversations, conversationId, next, historyBusy, historyError, sending, refresh, rename, remove } = useRubyStore();
  const [action, setAction] = useState<{ item: RubyConversation; kind: 'rename' | 'delete' } | null>(null);
  const [title, setTitle] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const act = async () => {
    if (!action || busy) return;
    setBusy(true); setError('');
    try { if (action.kind === 'rename') await rename(action.item.id, title.trim()); else await remove(action.item.id); setAction(null); }
    catch (failure) { setError(failure instanceof Error ? failure.message : t('ruby.historyError')); }
    finally { setBusy(false); }
  };
  return <aside className="ruby-history" aria-label={t('ruby.history')} aria-hidden={!visible} inert={!visible}>
    <div className="ruby-history-inner"><header><h2>{t('ruby.history')}</h2><button type="button" className="app-icon-button" onClick={onClose} aria-label={t('chat.close')}><X size={18} /></button></header>
      <button type="button" className="app-button app-button-secondary ruby-history-new" disabled={sending} onClick={onNew}><Plus size={17} />{t('ruby.newChat')}</button>
      <div className="ruby-history-list">
        {historyError && <div className="ruby-history-empty" role="alert"><p>{historyError}</p><button disabled={historyBusy} className="app-button app-button-secondary" onClick={() => { void refresh(); }}>{t('Retry')}</button></div>}
        {historyBusy && !conversations.length ? <div className="ruby-history-empty" role="status"><LoaderCircle size={20} className="motion-safe:animate-spin" />{t('ruby.historyLoading')}</div> : !historyError && !conversations.length ? <div className="ruby-history-empty"><MessageSquare size={24} /><p>{t('ruby.historyEmpty')}</p></div> : null}
        {conversations.map(item => <div key={item.id} className={`ruby-history-row ${conversationId === item.id ? 'is-active' : ''}`}>
          <button type="button" disabled={sending} aria-current={conversationId === item.id ? 'page' : undefined} onClick={() => onSelect(item.id)} title={item.title}><MessageSquare size={15} /><span><strong>{item.title}</strong><small>{formatDate(item.updatedAt, { day: '2-digit', month: '2-digit' })} · {t('ruby.answerCount', { count: item.turnCount })}</small></span></button>
          <EditorPopover label={t('ruby.conversationActions', { title: item.title })} icon={<MoreHorizontal size={17} />}>
            <button className="norpad-menu-item" disabled={sending} onClick={() => { setTitle(item.title); setError(''); setAction({ item, kind: 'rename' }); }}><Pencil size={16} />{t('ruby.rename')}</button>
            <button className="norpad-menu-item is-danger" disabled={sending} onClick={() => { setError(''); setAction({ item, kind: 'delete' }); }}><Trash2 size={16} />{t('ruby.deleteChat')}</button>
          </EditorPopover>
        </div>)}
        {next && <button type="button" disabled={historyBusy} className="app-button app-button-secondary ruby-history-more" onClick={() => { void refresh(next); }}>{t('norpad.loadMore')}</button>}
      </div><footer>{t('ruby.historyHint')}</footer>
    </div>
    {action && <Modal compact title={t(action.kind === 'rename' ? 'ruby.rename' : 'ruby.deleteChat')} onClose={() => { if (!busy) setAction(null); }}>
      <form onSubmit={event => { event.preventDefault(); void act(); }}>{action.kind === 'rename' ? <label className="block text-xs text-zinc-400">{t('ruby.conversationName')}<input data-autofocus required maxLength={120} className="norpad-name-input" value={title} onChange={event => setTitle(event.target.value)} /></label> : <><p className="break-words text-sm font-medium">{action.item.title}</p><p className="mt-3 text-sm leading-6 text-zinc-400">{t('ruby.deleteHint')}</p></>}
        {error && <p role="alert" className="mt-3 text-sm text-rose-300">{error}</p>}<div className="mt-5 flex justify-end gap-2"><button type="button" disabled={busy} className="app-button app-button-secondary" onClick={() => setAction(null)}>{t('Cancel')}</button><button type="submit" disabled={busy || (action.kind === 'rename' && !title.trim())} className={`app-button ${action.kind === 'delete' ? 'bg-red-500/15 text-red-300' : 'app-button-primary'}`}>{busy && <LoaderCircle size={15} className="motion-safe:animate-spin" />}{t(action.kind === 'rename' ? 'Save' : 'ruby.deleteChat')}</button></div>
      </form>
    </Modal>}
  </aside>;
}
