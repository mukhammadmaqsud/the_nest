import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowUp, BookOpen, ChevronRight, MessageCircle, ListChecks, LoaderCircle, KeyRound, PanelLeft, Plus, RotateCw, Shuffle, Target } from 'lucide-react';
import RuddyIcon from '@/components/ui/RuddyIcon';
import { api } from '@/lib/api';
import { t } from '@/i18n';
import { hasUnsavedRubyWork, useRubyStore } from '@/store/useRubyStore';
import { useAuthStore } from '@/store/useAuthStore';
import { nextIdeas } from './ideas';
import { rubyModes, type RubyMode } from './ruby';
import Modal from '@/components/ui/Modal';
import { useBackLayer } from '@/lib/useBackLayer';
import Answer from './Answer';
import History from './History';
import ModeSelector from './ModeSelector';
import PersonalKey from './PersonalKey';
import './ruby.css';

const icons = { general: MessageCircle, mentor: BookOpen, plan: ListChecks, practice: Target };
interface Config { enabled: boolean; personalKeyEnabled?: boolean; dailyLimit: number; maxPrompt: number; used?: number; remaining?: number; resetsAt?: string }

function resizeInput(input: HTMLTextAreaElement | null) {
  if (!input) return;
  const maximum = parseFloat(getComputedStyle(input).maxHeight) || 120;
  input.style.height = '0px';
  input.style.height = `${Math.min(maximum, input.scrollHeight)}px`;
}

export default function RubyAI() {
  const { draft, mode, turns, busy, sending, loading, error, conversationId, title, pending, personalKey, setDraft, setMode, send, clear, initialize, open, refresh } = useRubyStore();
  const account = useAuthStore(state => state.user!.id);
  const [ideas, setIdeas] = useState(() => nextIdeas(account));
  const [configState, setConfig] = useState<(Config & { account: string }) | null>(null);
  const config = configState?.account === account ? configState : null;
  const [failed, setFailed] = useState(false);
  const [checking, setChecking] = useState(true);
  const [retry, setRetry] = useState(0);
  const [confirmClear, setConfirmClear] = useState(false);
  const [history, setHistory] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [narrow, setNarrow] = useState(() => innerWidth < 1100);
  const root = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const following = useRef(true);
  useBackLayer(history && narrow, () => setHistory(false), 30);
  useEffect(() => {
    if (!history) return;
    const previous = document.activeElement as HTMLElement | null;
    root.current?.querySelector<HTMLElement>('.ruby-history button')?.focus();
    return () => { if (previous?.isConnected) previous.focus({ preventScroll: true }); };
  }, [history, settingsOpen]);
  useEffect(() => {
    void initialize();
    let inputWidth = -1;
    const observer = new ResizeObserver(entries => {
      for (const entry of entries) {
        if (entry.target === root.current) setNarrow(entry.contentRect.width <= 900);
        if (entry.target === field.current) {
          const width = entry.borderBoxSize?.[0]?.inlineSize ?? entry.contentRect.width;
          if (width !== inputWidth) { inputWidth = width; resizeInput(field.current); }
        }
      }
    });
    observer.observe(root.current!);
    if (field.current) observer.observe(field.current);
    const wake = () => { if (document.visibilityState !== 'hidden') { const state = useRubyStore.getState(); void state.refresh(); if (state.conversationId && !state.sending) void state.open(state.conversationId, true); } };
    window.addEventListener('online', wake); window.addEventListener('focus', wake); document.addEventListener('visibilitychange', wake);
    return () => { observer.disconnect(); window.removeEventListener('online', wake); window.removeEventListener('focus', wake); document.removeEventListener('visibilitychange', wake); };
  }, [initialize]);
  useEffect(() => {
    if (!busy || sending || !conversationId) return;
    const timer = setInterval(() => { void open(conversationId, true); void refresh(); }, 2500);
    return () => clearInterval(timer);
  }, [busy, sending, conversationId, open, refresh]);
  useEffect(() => {
    const controller = new AbortController();
    void api<Config>('/ruddy/config/', { signal: controller.signal }).then(value => { if (!controller.signal.aborted) { setConfig({ ...value, account }); setFailed(false); } }).catch(() => { if (!controller.signal.aborted) setFailed(true); }).finally(() => { if (!controller.signal.aborted) setChecking(false); });
    return () => controller.abort();
  }, [retry, sending, account]);
  useEffect(() => {
    const update = () => { if (document.visibilityState !== 'hidden') setRetry(value => value + 1); };
    const reset = config?.resetsAt ? Date.parse(config.resetsAt) - Date.now() : NaN;
    const timer = Number.isFinite(reset) && reset > 0 ? setTimeout(update, Math.min(reset + 1000, 86_401_000)) : undefined;
    window.addEventListener('focus', update);
    document.addEventListener('visibilitychange', update);
    return () => { clearTimeout(timer); window.removeEventListener('focus', update); document.removeEventListener('visibilitychange', update); };
  }, [config?.resetsAt]);
  useLayoutEffect(() => {
    resizeInput(field.current);
  }, [draft]);
  useEffect(() => {
    following.current = true;
  }, [conversationId]);
  useEffect(() => {
    const observer = new ResizeObserver(() => { if (following.current && scroll.current && (useRubyStore.getState().turns.length || useRubyStore.getState().pending)) scroll.current.scrollTop = scroll.current.scrollHeight; });
    observer.observe(content.current!);
    return () => observer.disconnect();
  }, []);
  const exhausted = !personalKey && config?.remaining === 0;
  const serviceReady = personalKey ? !!config?.personalKeyEnabled : !!config?.enabled;
  const submit = (event?: FormEvent) => { event?.preventDefault(); if (serviceReady && !exhausted) { following.current = true; void send(); } };
  const showSettings = () => { setSettingsOpen(true); setHistory(true); };
  const start = (next: RubyMode) => { setMode(next); setDraft(t(`ruby.idea.${ideas[next]}.prompt`)); field.current?.focus({ preventScroll: true }); };
  const newChat = () => { if (draft.trim()) setConfirmClear(true); else { clear(); setIdeas(nextIdeas(account)); if (narrow) setHistory(false); } };
  return <div className="ruby-shell" ref={root} data-history={history ? 'open' : 'closed'}>
    {history && narrow && <button className="ruby-history-backdrop" aria-label={t('chat.close')} onClick={() => setHistory(false)} />}
    <History visible={history} settingsOpen={settingsOpen} onSettingsChange={setSettingsOpen} onClose={() => setHistory(false)} onNew={newChat} onSelect={id => { void open(id); if (narrow) setHistory(false); }} settings={<>
      {config && <section className="ruby-settings-usage"><h3>{t('ruby.allowanceTitle')}</h3><p className="ruby-allowance" role="status">{personalKey ? t('ruby.personalAllowance') : (typeof config.remaining === 'number' ? t('ruby.dailyAllowance').replace('{remaining}', String(config.remaining)) : t('ruby.dailyLimitOnly')).replace('{limit}', String(config.dailyLimit))}</p>{config.resetsAt && !personalKey && <p className="ruby-reset-time">{t('ruby.resetsAt').replace('{time}', new Date(config.resetsAt).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }))}</p>}<PersonalKey key={account} available={!!config.personalKeyEnabled} /></section>}
      <details><summary>{t('ruby.about')}</summary><p>{t('ruby.betaExplanation')}</p></details>
      <details><summary>{t('ruby.privacyTitle')}</summary><p>{t('ruby.privacy')} <a href="https://ai.google.dev/gemini-api/terms" target="_blank" rel="noreferrer">{t('ruby.providerTerms')}</a></p></details>
    </>} />
    <div className="ruby-page" inert={history && narrow} aria-hidden={history && narrow || undefined} data-app-unsaved={hasUnsavedRubyWork()}>
    <header className="ruby-header"><button type="button" className="app-icon-button" aria-label={t('ruby.history')} aria-expanded={history} aria-controls="ruby-side-panel" onClick={() => { setSettingsOpen(false); setHistory(value => !value); }}><PanelLeft size={20} /></button><div className="ruby-wordmark"><span><RuddyIcon size={22} /></span><div><h1>RuddyAI <span className="ruby-beta">Beta</span></h1><p title={title}>{title || t('ruby.tagline')}</p></div></div><button type="button" className="app-icon-button" aria-label={t('ruby.newChat')} title={t('ruby.newChat')} disabled={sending} onClick={newChat}><Plus size={21} /></button></header>
    <div className="ruby-scroll" ref={scroll} onScroll={event => { const element = event.currentTarget; following.current = element.scrollHeight - element.scrollTop - element.clientHeight < 100; }}>
      <div className="ruby-content" ref={content}>
        {loading && <div className="ruby-thinking" role="status"><LoaderCircle size={18} className="motion-safe:animate-spin" />{t('ruby.conversationLoading')}</div>}
        {!loading && !turns.length && !pending && <section className="ruby-welcome">
          <h2>{t('ruby.welcome')}</h2><p className="ruby-intro">{t('ruby.intro')}</p>
          <div className="ruby-ideas-heading"><span>{t('ruby.ideas')}</span><button type="button" disabled={busy} onClick={() => setIdeas(nextIdeas(account))}><Shuffle size={15} />{t('ruby.shuffleIdeas')}</button></div>
          <div className="ruby-starters">{rubyModes.map(item => { const Icon = icons[item]; return <button type="button" key={item} onClick={() => start(item)} disabled={busy}><span className="ruby-starter-icon"><Icon size={20} /></span><span><strong>{t(`ruby.idea.${ideas[item]}.title`)}</strong><small>{t(`ruby.mode.${item}`)}</small></span><ChevronRight size={16} /></button>; })}</div>
        </section>}
        {turns.map(turn => <Answer key={turn.id} turn={turn} />)}
        {pending?.status === 'PENDING' && <div className="ruby-question"><span>{t(`ruby.mode.${pending.mode}`)}</span><p>{pending.prompt}</p></div>}
        {busy && <div className="ruby-thinking" role="status"><LoaderCircle size={17} className="motion-safe:animate-spin" /><span>{t('ruby.thinking')}</span></div>}
      </div>
    </div>
    <div className="ruby-composer-wrap"><div className="ruby-composer-inner">
      {failed && <div className="ruby-notice" role="alert"><p>{t('ruby.configError')}</p><button type="button" className="app-icon-button" aria-label={t('Retry')} onClick={() => { setFailed(false); setChecking(true); setRetry(value => value + 1); }}><RotateCw size={16} /></button></div>}
      {config && !serviceReady && <div role="status" className="ruby-notice"><p>{t('ruby.notConfigured')}</p><button type="button" className="app-icon-button" disabled={checking} aria-label={t('ruby.checkConnection')} title={t('ruby.checkConnection')} onClick={() => { setChecking(true); setRetry(value => value + 1); }}><RotateCw size={16} className={checking ? 'motion-safe:animate-spin' : ''} /></button></div>}
      {error && <p className="ruby-notice is-error" role="alert">{error}</p>}
      <form className="ruby-composer" onSubmit={submit} aria-label={t('ruby.questionForm')}>
        <div className="ruby-input-row">
          <textarea ref={field} className="ruby-input" rows={1} maxLength={4000} readOnly={busy || loading} value={draft} onChange={event => setDraft(event.target.value)} placeholder={turns.length ? t('ruby.followUp') : t('ruby.promptPlaceholder')} aria-label={t('ruby.prompt')} onKeyDown={event => { if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) { event.preventDefault(); submit(); } }} />
          <div className="ruddy-composer-tools">
            <div className="ruby-composer-options"><ModeSelector value={mode} onChange={setMode} disabled={busy || loading} />{config && <button type="button" className="ruby-quota-short" onClick={showSettings} aria-controls="ruby-side-panel" aria-expanded={history && settingsOpen} aria-label={t('ruby.settingsAction') + ' · ' + (personalKey ? t('ruby.personalMode') : (typeof config.remaining === 'number' ? t('ruby.dailyAllowance').replace('{remaining}', String(config.remaining)).replace('{limit}', String(config.dailyLimit)) : t('ruby.dailyLimitOnly').replace('{limit}', String(config.dailyLimit))))} title={t('ruby.settingsAction')}>{personalKey ? <><KeyRound size={13} />API</> : <>{config.remaining ?? '–'}/{config.dailyLimit}</>}</button>}</div>
            <button type="submit" className="ruby-send" disabled={!serviceReady || exhausted || busy || loading || !draft.trim()} aria-label={t('ruby.send')} title={t('ruby.send')}>{busy ? <LoaderCircle size={19} className="motion-safe:animate-spin" /> : <ArrowUp size={21} />}</button>
          </div>
        </div>
        {draft.length >= 3200 && <div className="ruby-input-footer"><span className="tabular-nums">{draft.length}/4000</span></div>}
      </form>
    </div></div>
    {confirmClear && <Modal compact title={t('ruby.newChat')} onClose={() => setConfirmClear(false)}><p className="text-sm leading-6 text-zinc-400">{t('ruby.clearHint')}</p><div className="mt-5 flex justify-end gap-2"><button className="app-button app-button-secondary" onClick={() => setConfirmClear(false)}>{t('Cancel')}</button><button className="app-button app-button-primary" onClick={() => { clear(); setIdeas(nextIdeas(account)); setConfirmClear(false); if (narrow) setHistory(false); }}>{t('ruby.startNew')}</button></div></Modal>}
    </div>
  </div>;
}
