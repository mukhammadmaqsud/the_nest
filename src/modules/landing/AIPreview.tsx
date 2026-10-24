import { useEffect, useMemo, useState } from 'react';
import { ArrowUp, RotateCcw } from 'lucide-react';
import { useReducedMotion } from 'framer-motion';
import { Link } from 'react-router-dom';
import RuddyIcon from '@/components/ui/RuddyIcon';
import ModeSelector from '@/modules/ruby/ModeSelector';
import Markdown from '@/modules/ruby/Markdown';
import type { RubyMode } from '@/modules/ruby/ruby';
import { t } from '@/i18n';

function SampleAnswer({ mode, visible, revision }: { mode: RubyMode; visible: boolean; revision: number }) {
  const reduced = useReducedMotion();
  const body = t(`demo.ai.${mode}`);
  const characters = useMemo(() => Array.from(body), [body]);
  const [length, setLength] = useState(visible && !reduced ? 0 : characters.length);
  const [choice, setChoice] = useState<number | null>(null);
  useEffect(() => {
    if (!visible || reduced) return;
    let frame: number; const start = performance.now();
    const reveal = (now: number) => { const progress = Math.min(1, (now - start) / 1500); setLength(Math.ceil(characters.length * progress)); if (progress < 1) frame = requestAnimationFrame(reveal); };
    frame = requestAnimationFrame(reveal); return () => cancelAnimationFrame(frame);
  }, [characters, visible, reduced, revision]);
  const revealing = length < characters.length;
  return <div className="demo-ai-answer ruby-answer" aria-busy={revealing}>
    <div className="ruby-answer-brand"><RuddyIcon size={17} />RuddyAI<span>{t('demo.sampleAnswer')}</span></div>
    <div className={revealing ? 'demo-is-typing' : ''}><Markdown>{characters.slice(0, length).join('')}</Markdown></div>
    {mode === 'practice' && !revealing && <div className="demo-quiz"><div role="group" aria-label={t('demo.quizAnswer')}>{[2, 4, 8].map((number, index) => <button type="button" key={number} aria-pressed={choice === index} onClick={() => setChoice(index)}>{t('demo.cells', { count: number })}</button>)}</div>{choice !== null && <p role="status">{t(choice === 0 ? 'demo.quizCorrect' : 'demo.quizReview')}</p>}</div>}
  </div>;
}

export default function AIPreview({ visible }: { visible: boolean }) {
  const [mode, setMode] = useState<RubyMode>('mentor');
  const [revision, setRevision] = useState(0);
  return <div className="demo-ai">
    <header><RuddyIcon size={22} /><h3>RuddyAI</h3><span>{t('demo.guidedSample')}</span></header>
    <div className="demo-ai-scroll"><div className="ruby-question"><span>{t(`ruby.mode.${mode}`)}</span><p>{t(`demo.question.${mode}`)}</p></div><SampleAnswer key={`${mode}-${revision}-${visible}`} mode={mode} visible={visible} revision={revision} /></div>
    <div className="demo-ai-composer"><form className="ruby-input-row" onSubmit={event => { event.preventDefault(); setRevision(value => value + 1); }}><textarea className="ruby-input" rows={1} readOnly aria-label={t('demo.sampleQuestion')} value={t(`demo.question.${mode}`)} /><div className="ruddy-composer-tools"><ModeSelector value={mode} onChange={setMode} disabled={!visible} /><button type="submit" className="ruby-send" aria-label={t('demo.showAnswer')}><ArrowUp size={19} /></button></div></form><div className="demo-ai-footnote"><span><RotateCcw size={11} />{t('demo.aiHint')}</span><Link to="/auth?mode=register">{t('welcome.createAccount')}</Link></div></div>
  </div>;
}
