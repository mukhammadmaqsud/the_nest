import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowUp, BookOpen, Check, ChevronRight, Copy, Gem, ListChecks, LoaderCircle, NotebookPen, Plus, RotateCw, Shuffle, Sparkles, Target } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { api } from '@/lib/api';
import { t } from '@/i18n';
import { hasUnsavedRubyWork, useRubyStore } from '@/store/useRubyStore';
import { useAuthStore } from '@/store/useAuthStore';
import { nextIdeas } from './ideas';
import { rubyModes, replyText, type RubyMode, type RubyTurn } from './ruby';
import Modal from '@/components/ui/Modal';
import './ruby.css';

const icons = { explain: Sparkles, summary: BookOpen, plan: ListChecks, practice: Target };
interface Config { enabled: boolean; dailyLimit: number; maxPrompt: number }

function Answer({ turn }: { turn: RubyTurn }) {
  const navigate = useNavigate();
  const save = useRubyStore(state => state.save);
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState(false);
  const copy = async () => {
    try {
      if (!navigator.clipboard) throw new Error('clipboard unavailable');
      await navigator.clipboard.writeText(replyText(turn.reply)); setCopied(true); setCopyError(false);
    } catch { setCopyError(true); }
  };
  return <article className="ruby-turn">
    <div className="ruby-question"><span>{t(`ruby.mode.${turn.mode}`)}</span><p>{turn.prompt}</p></div>
    <div className="ruby-answer">
      <div className="ruby-answer-brand"><Gem size={17} /><span>Ruby AI</span></div>
      <h2>{turn.reply.title}</h2>
      {turn.reply.sections.map((section, index) => <section key={index} className="ruby-answer-section"><h3><span>{String(index + 1).padStart(2, '0')}</span>{section.heading}</h3><p>{section.body}</p></section>)}
      {turn.reply.question && <div className="ruby-check"><Target size={18} /><p>{turn.reply.question}</p></div>}
      <div className="ruby-answer-actions">
        <button type="button" className="app-button app-button-secondary" onClick={() => { const id = save(turn.id); if (id) navigate(`/app/norpad?note=${encodeURIComponent(id)}`); }}><NotebookPen size={16} />{t(turn.noteId ? 'ruby.openNote' : 'ruby.saveNote')}<ChevronRight size={14} /></button>
        <button type="button" className="app-icon-button" aria-label={t('ruby.copy')} title={t('ruby.copy')} onClick={() => { void copy(); }}>{copied ? <Check size={17} /> : <Copy size={17} />}</button>
        {copyError && <span role="status">{t('ruby.copyError')}</span>}
      </div>
    </div>
  </article>;
}

export default function RubyAI() {
  const { draft, mode, turns, busy, error, setDraft, setMode, send, clear } = useRubyStore();
  const account = useAuthStore(state => state.user!.id);
  const [ideas, setIdeas] = useState(() => nextIdeas(account));
  const [config, setConfig] = useState<Config | null>(null);
  const [failed, setFailed] = useState(false);
  const [checking, setChecking] = useState(true);
  const [retry, setRetry] = useState(0);
  const [confirmClear, setConfirmClear] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);
  const scroll = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const controller = new AbortController();
    void api<Config>('/ruby/config/', { signal: controller.signal }).then(value => { setConfig(value); setFailed(false); }).catch(() => { if (!controller.signal.aborted) setFailed(true); }).finally(() => { if (!controller.signal.aborted) setChecking(false); });
    return () => controller.abort();
  }, [retry]);
  useLayoutEffect(() => {
    const input = field.current;
    if (!input) return;
    input.style.height = 'auto'; input.style.height = `${Math.min(176, Math.max(64, input.scrollHeight))}px`;
  }, [draft]);
  useEffect(() => { if (scroll.current) scroll.current.scrollTop = scroll.current.scrollHeight; }, [turns.length, busy]);
  const submit = (event?: FormEvent) => { event?.preventDefault(); if (config?.enabled) void send(); };
  const start = (next: RubyMode) => { setMode(next); setDraft(t(`ruby.idea.${ideas[next]}.prompt`)); field.current?.focus({ preventScroll: true }); };
  return <div className="ruby-page" data-app-unsaved={hasUnsavedRubyWork()}>
    <header className="ruby-header"><div className="ruby-wordmark"><span><Gem size={22} /></span><div><h1>Ruby AI<span>·</span></h1><p>{t('ruby.tagline')}</p></div></div><button type="button" className="app-icon-button" aria-label={t('ruby.newChat')} title={t('ruby.newChat')} disabled={busy || (!turns.length && !draft)} onClick={() => setConfirmClear(true)}><Plus size={21} /></button></header>
    <div className="ruby-scroll" ref={scroll}>
      <div className="ruby-content">
        {!turns.length && <section className="ruby-welcome">
          <div className="ruby-orb" aria-hidden="true"><Gem size={32} /></div>
          <p className="ruby-eyebrow">{t('ruby.eyebrow')}</p><h2>{t('ruby.welcome')}</h2><p className="ruby-intro">{t('ruby.intro')}</p>
          <div className="ruby-ideas-heading"><span>{t('ruby.ideas')}</span><button type="button" disabled={busy} onClick={() => setIdeas(nextIdeas(account))}><Shuffle size={15} />{t('ruby.shuffleIdeas')}</button></div>
          <div className="ruby-starters">{rubyModes.map(item => { const Icon = icons[item]; return <button type="button" key={item} onClick={() => start(item)} disabled={busy}><span className="ruby-starter-icon"><Icon size={20} /></span><span><strong>{t(`ruby.mode.${item}`)}</strong><small>{t(`ruby.idea.${ideas[item]}.title`)}</small></span><ChevronRight size={16} /></button>; })}</div>
        </section>}
        {turns.map(turn => <Answer key={turn.id} turn={turn} />)}
        {busy && <div className="ruby-thinking" role="status"><LoaderCircle size={17} className="motion-safe:animate-spin" /><span>{t('ruby.thinking')}</span></div>}
      </div>
    </div>
    <div className="ruby-composer-wrap"><div className="ruby-composer-inner">
      {failed && <div className="ruby-notice" role="alert"><p>{t('ruby.configError')}</p><button type="button" className="app-icon-button" aria-label={t('Retry')} onClick={() => { setFailed(false); setChecking(true); setRetry(value => value + 1); }}><RotateCw size={16} /></button></div>}
      {config && !config.enabled && <div role="status" className="ruby-notice"><p>{t('ruby.notConfigured')}</p><button type="button" className="app-icon-button" disabled={checking} aria-label={t('ruby.checkConnection')} title={t('ruby.checkConnection')} onClick={() => { setChecking(true); setRetry(value => value + 1); }}><RotateCw size={16} className={checking ? 'motion-safe:animate-spin' : ''} /></button></div>}
      {error && <p className="ruby-notice is-error" role="alert">{error}</p>}
      <form className="ruby-composer" onSubmit={submit} aria-label={t('ruby.questionForm')}>
        <div className="ruby-modes" role="group" aria-label={t('ruby.chooseMode')}>{rubyModes.map(item => { const Icon = icons[item]; return <button type="button" key={item} disabled={busy} aria-pressed={mode === item} onClick={() => setMode(item)}><Icon size={15} /><span>{t(`ruby.mode.${item}`)}</span></button>; })}</div>
        <div className="ruby-input-row"><textarea ref={field} className="ruby-input" rows={2} maxLength={4000} readOnly={busy} value={draft} onChange={event => setDraft(event.target.value)} placeholder={turns.length ? t('ruby.followUp') : t('ruby.ideaPlaceholder', { idea: t(`ruby.idea.${ideas[mode]}.title`) })} aria-label={t('ruby.prompt')} onKeyDown={event => { if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) { event.preventDefault(); submit(); } }} /><button type="submit" className="ruby-send" disabled={!config?.enabled || busy || !draft.trim()} aria-label={t('ruby.send')} title={t('ruby.send')}>{busy ? <LoaderCircle size={19} className="motion-safe:animate-spin" /> : <ArrowUp size={21} />}</button></div>
        <div className="ruby-input-footer"><span>{t('ruby.privateContext')}</span><span className="tabular-nums">{draft.length}/4000</span></div>
      </form>
      <div className="ruby-footnote"><span>{t('ruby.powered')}</span><details><summary>{t('ruby.privacyTitle')}</summary><p>{t('ruby.privacy')} <a href="https://ai.google.dev/gemini-api/terms" target="_blank" rel="noreferrer">{t('ruby.providerTerms')}</a></p></details></div>
    </div></div>
    {confirmClear && <Modal compact title={t('ruby.newChat')} onClose={() => setConfirmClear(false)}><p className="text-sm leading-6 text-zinc-400">{t('ruby.clearHint')}</p><div className="mt-5 flex justify-end gap-2"><button className="app-button app-button-secondary" onClick={() => setConfirmClear(false)}>{t('Cancel')}</button><button className="app-button app-button-primary" onClick={() => { clear(); setIdeas(nextIdeas(account)); setConfirmClear(false); }}>{t('ruby.startNew')}</button></div></Modal>}
  </div>;
}
