import { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, Copy, NotebookPen, Plus } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { t } from '@/i18n';
import RuddyIcon from '@/components/ui/RuddyIcon';
import Markdown from './MarkdownView';
import { useRubyStore } from '@/store/useRubyStore';
import { replyText, type RubyTurn } from './ruby';
import NoteReference from './NoteReference';
import { revealCount, revealTimeline } from './reveal';

export default function Answer({ turn }: { turn: RubyTurn }) {
  const navigate = useNavigate();
  const save = useRubyStore(state => state.save);
  const appendToNote = useRubyStore(state => state.appendToNote);
  const animate = useRubyStore(state => state.animatedId === turn.id);
  const finish = useRubyStore(state => state.finishReveal);
  const done = useCallback(() => finish(turn.id), [finish, turn.id]);
  const fieldText = JSON.stringify([turn.reply.title, ...turn.reply.sections.flatMap(section => [section.heading, section.body]), turn.reply.question]);
  const fields = useMemo(() => (JSON.parse(fieldText) as string[]).map(text => Array.from(text)), [fieldText]);
  const total = fields.reduce((sum, field) => sum + field.length, 0);
  const timeline = useMemo(() => revealTimeline(fields.map(field => field.join(''))), [fields]);
  const [count, setCount] = useState(() => animate && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : Infinity);
  useEffect(() => {
    if (!animate) return;
    const preference = matchMedia('(prefers-reduced-motion: reduce)');
    if (preference.matches) { done(); return; }
    let frame = 0, start: number | undefined;
    const duration = timeline.at(-1)?.at ?? 0;
    const tick = (time: number) => {
      start ??= time;
      const elapsed = time - start;
      setCount(revealCount(timeline, elapsed));
      if (elapsed < duration) frame = requestAnimationFrame(tick); else done();
    };
    const reduce = () => { if (preference.matches) done(); };
    preference.addEventListener('change', reduce);
    frame = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(frame); preference.removeEventListener('change', reduce); };
  }, [animate, timeline, done]);
  let remaining = animate ? count : Infinity;
  const text = fields.map(field => { const value = field.slice(0, remaining).join(''); remaining = Math.max(0, remaining - field.length); return value; });
  const revealing = animate && count < total;
  const [copied, setCopied] = useState(false), [copyError, setCopyError] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(replyText(turn.reply)); setCopied(true); setCopyError(false); }
    catch { setCopyError(true); }
  };
  return <article className="ruby-turn">
    <div className="ruby-question"><span>{t(`ruby.mode.${turn.mode}`)}</span><p>{turn.prompt}</p>{turn.noteContext && <NoteReference context={turn.noteContext} />}</div>
    <div className="ruby-answer" data-revealing={revealing}>
      <div className="ruby-answer-brand"><RuddyIcon size={17} /><span>RuddyAI</span>{revealing && <button type="button" onClick={done}>{t('ruby.showFullAnswer')}</button>}</div>
      {revealing && <div className="sr-only">{replyText(turn.reply)}</div>}
      <div aria-hidden={revealing || undefined}>
        {text[0] && <h2>{text[0]}</h2>}
        {turn.reply.sections.map((_, index) => (text[1 + index * 2] || text[2 + index * 2]) && <section key={index} className={`ruby-answer-section ${revealing ? 'ruby-reveal-part' : ''}`}>{text[1 + index * 2] && <h3>{text[1 + index * 2]}</h3>}<Markdown>{text[2 + index * 2]}</Markdown></section>)}
        {text.at(-1) && <div className={`ruby-check ${revealing ? 'ruby-reveal-part' : ''}`}><Markdown>{text.at(-1)!}</Markdown></div>}
        {revealing && <span className="ruby-reveal-cursor" aria-hidden="true" />}
      </div>
      {!revealing && <div className="ruby-answer-actions">
        <span className="ruby-saved"><Check size={14} />{t('ruby.savedInHistory')}</span>
        {turn.noteContext && <button type="button" className="app-button app-button-secondary ruby-append-note" title={t('ruby.appendNoteHint')} onClick={() => { const id = appendToNote(turn.id); if (id) navigate(`/app/norpad?note=${encodeURIComponent(id)}`); }}>{turn.appendedNoteId ? <Check size={15} /> : <Plus size={15} />}{t(turn.appendedNoteId ? 'ruby.openSourceNote' : 'ruby.appendToNote')}</button>}
        <button type="button" className="app-icon-button" aria-label={t('ruby.copy')} title={t('ruby.copy')} onClick={() => { void copy(); }}>{copied ? <Check size={17} /> : <Copy size={17} />}</button>
        <button type="button" className="app-icon-button" aria-label={t(turn.noteId ? 'ruby.openNote' : turn.noteContext ? 'ruby.exportNewNote' : 'ruby.exportNote')} title={t(turn.noteId ? 'ruby.openNote' : turn.noteContext ? 'ruby.exportNewNote' : 'ruby.exportNote')} onClick={() => { const id = save(turn.id); if (id) navigate(`/app/norpad?note=${encodeURIComponent(id)}`); }}><NotebookPen size={17} /></button>
        {copyError && <span role="status">{t('ruby.copyError')}</span>}
      </div>}
    </div>
  </article>;
}
