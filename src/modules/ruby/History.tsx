import { useRef, useState, type ReactNode } from 'react';
import { ArrowLeft, LoaderCircle, MessageSquare, MoreHorizontal, Pencil, Pin, PinOff, Plus, Settings2, Trash2, X } from 'lucide-react';
import { formatDate, t } from '@/i18n';
import { useRubyStore } from '@/store/useRubyStore';
import Modal from '@/components/ui/Modal';
import EditorPopover from '../norpad/EditorPopover';
import type { RubyConversation } from './ruby';

export default function History({ visible, onClose, onNew, onSelect, settings, settingsOpen, onSettingsChange }: {
  visible: boolean; onClose: () => void; onNew: () => void; onSelect: (id: string) => void;
  settings: ReactNode; settingsOpen: boolean; onSettingsChange: (open: boolean) => void;
}) {
  const { conversations, conversationId, next, historyBusy, historyError, sending, refresh, rename, remove, setPinned } = useRubyStore();
  const [action, setAction] = useState<{ item: RubyConversation; kind: 'rename' | 'delete' } | null>(null);
  const root = useRef<HTMLElement>(null);
  const [pinBusy, setPinBusy] = useState<string | null>(null);
  const [pinError, setPinError] = useState('');
  const pinned = conversations.filter(item => item.pinnedAt).sort((a, b) => (b.pinnedAt ?? '').localeCompare(a.pinnedAt ?? '') || a.id.localeCompare(b.id));
  const other = conversations.filter(item => !item.pinnedAt);
  const togglePin = async (item: RubyConversation) => {
    if (pinBusy) return;
    setPinBusy(item.id); setPinError('');
    try {
      await setPinned(item.id, !item.pinnedAt);
      requestAnimationFrame(() => root.current?.querySelector<HTMLElement>(`[data-conversation-id="${item.id}"] > button`)?.focus({ preventScroll: true }));
    } catch (failure) { setPinError(failure instanceof Error ? failure.message : t('ruby.historyError')); }
    finally { setPinBusy(null); }
  };
  const [title, setTitle] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const act = async () => {
    if (!action || busy) return;
    setBusy(true); setError('');
    try { if (action.kind === 'rename') await rename(action.item.id, title.trim()); else await remove(action.item.id); setAction(null); }
    catch (failure) { setError(failure instanceof Error ? failure.message : t('ruby.historyError')); }
    finally { setBusy(false); }
  };
  return <aside id="ruby-side-panel" ref={root} className="ruby-history" aria-label={t(settingsOpen ? 'ruby.settingsAction' : 'ruby.history')} aria-hidden={!visible} inert={!visible}>
    <div className="ruby-history-inner"><header>{settingsOpen && <button type="button" className="app-icon-button" aria-label={t('ruby.history')} onClick={() => onSettingsChange(false)}><ArrowLeft size={18} /></button>}<h2>{t(settingsOpen ? 'ruby.settings' : 'ruby.history')}</h2><button type="button" className="app-icon-button" onClick={onClose} aria-label={t('chat.close')}><X size={18} /></button></header>
      {settingsOpen ? <div className="ruby-history-settings">{settings}</div> : <>
      <button type="button" className="app-button app-button-secondary ruby-history-new" disabled={sending} onClick={onNew}><Plus size={17} />{t('ruby.newChat')}</button>
      <div className="ruby-history-list">
        {pinError && <p className="ruby-history-error" role="alert">{pinError}</p>}
        {historyError && <div className="ruby-history-empty" role="alert"><p>{historyError}</p><button disabled={historyBusy} className="app-button app-button-secondary" onClick={() => { void refresh(); }}>{t('Retry')}</button></div>}
        {historyBusy && !conversations.length ? <div className="ruby-history-empty" role="status"><LoaderCircle size={20} className="motion-safe:animate-spin" />{t('ruby.historyLoading')}</div> : !historyError && !conversations.length ? <div className="ruby-history-empty"><MessageSquare size={24} /><p>{t('ruby.historyEmpty')}</p></div> : null}
        {[{ name: t('ruby.pinned'), items: pinned }, { name: pinned.length ? t('ruby.otherChats') : '', items: other }].filter(group => group.items.length).map(group => <section className="ruby-history-group" key={group.name || 'chats'} aria-label={group.name || t('ruby.history')}>
        {group.name && <h3>{group.name}</h3>}
        {group.items.map(item => <div key={item.id} data-conversation-id={item.id} className={`ruby-history-row ${conversationId === item.id ? 'is-active' : ''}`}>
          <button type="button" disabled={sending} aria-current={conversationId === item.id ? 'page' : undefined} onClick={() => onSelect(item.id)} title={item.title}>{item.pinnedAt ? <Pin size={15} aria-label={t('ruby.pinned')} /> : <MessageSquare size={15} aria-hidden="true" />}<span><strong>{item.title}</strong><small>{formatDate(item.updatedAt, { day: '2-digit', month: '2-digit' })} · {t('ruby.answerCount', { count: item.turnCount })}</small></span></button>
          <EditorPopover width={240} label={t('ruby.conversationActions', { title: item.title })} icon={<MoreHorizontal size={17} />}>
            <button className="norpad-menu-item" disabled={sending || !!pinBusy} onClick={() => void togglePin(item)}>{pinBusy === item.id ? <LoaderCircle size={16} className="motion-safe:animate-spin" /> : item.pinnedAt ? <PinOff size={16} /> : <Pin size={16} />}{t(item.pinnedAt ? 'ruby.unpin' : 'ruby.pin')}</button>
            <button className="norpad-menu-item" disabled={sending || !!pinBusy} onClick={() => { setTitle(item.title); setError(''); setAction({ item, kind: 'rename' }); }}><Pencil size={16} />{t('ruby.rename')}</button>
            <button className="norpad-menu-item is-danger" disabled={sending || !!pinBusy} onClick={() => { setError(''); setAction({ item, kind: 'delete' }); }}><Trash2 size={16} />{t('ruby.deleteChat')}</button>
          </EditorPopover>
        </div>)}
        </section>)}
        {next && <button type="button" disabled={historyBusy} className="app-button app-button-secondary ruby-history-more" onClick={() => { void refresh(next); }}>{t('norpad.loadMore')}</button>}
      </div><footer><button type="button" className="ruby-settings-link" onClick={() => onSettingsChange(true)}><Settings2 size={17} />{t('ruby.settingsAction')}</button></footer>
      </>}
    </div>
    {action && <Modal compact title={t(action.kind === 'rename' ? 'ruby.rename' : 'ruby.deleteChat')} onClose={() => { if (!busy) setAction(null); }}>
      <form onSubmit={event => { event.preventDefault(); void act(); }}>{action.kind === 'rename' ? <label className="block text-xs text-zinc-400">{t('ruby.conversationName')}<input data-autofocus required maxLength={120} className="norpad-name-input" value={title} onChange={event => setTitle(event.target.value)} /></label> : <><p className="break-words text-sm font-medium">{action.item.title}</p><p className="mt-3 text-sm leading-6 text-zinc-400">{t('ruby.deleteHint')}</p></>}
        {error && <p role="alert" className="mt-3 text-sm text-rose-300">{error}</p>}<div className="mt-5 flex justify-end gap-2"><button type="button" disabled={busy} className="app-button app-button-secondary" onClick={() => setAction(null)}>{t('Cancel')}</button><button type="submit" disabled={busy || (action.kind === 'rename' && !title.trim())} className={`app-button ${action.kind === 'delete' ? 'bg-red-500/15 text-red-300' : 'app-button-primary'}`}>{busy && <LoaderCircle size={15} className="motion-safe:animate-spin" />}{t(action.kind === 'rename' ? 'Save' : 'ruby.deleteChat')}</button></div>
      </form>
    </Modal>}
  </aside>;
}
