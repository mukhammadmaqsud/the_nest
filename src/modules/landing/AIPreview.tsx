import { ArrowUp } from 'lucide-react';
import { Link } from 'react-router-dom';
import RuddyIcon from '@/components/ui/RuddyIcon';
import ModeSelector from '@/modules/ruby/ModeSelector';
import Markdown from '@/modules/ruby/Markdown';
import type { RubyMode } from '@/modules/ruby/ruby';
import { t } from '@/i18n';
import { useDemoSession } from './useDemoSession';

function SampleAnswer({ mode }: { mode: RubyMode }) {
  const { quizChoice: choice, setQuizChoice: setChoice } = useDemoSession();
  return <div className="demo-ai-answer ruby-answer">
    <div className="ruby-answer-brand"><RuddyIcon size={17} />RuddyAI<span>{t('demo.sampleAnswer')}</span></div>
    <Markdown>{t(`demo.ai.${mode}`)}</Markdown>
    {mode === 'practice' && <div className="demo-quiz"><div role="group" aria-label={t('demo.quizAnswer')}>{[2, 4, 8].map((number, index) => <button type="button" key={number} aria-pressed={choice === index} onClick={() => setChoice(index)}>{t('demo.cells', { count: number })}</button>)}</div>{choice !== null && <p role="status">{t(choice === 0 ? 'demo.quizCorrect' : 'demo.quizReview')}</p>}</div>}
  </div>;
}

export default function AIPreview({ visible }: { visible: boolean }) {
  const { aiMode: mode, setAiMode: setMode, accountHome } = useDemoSession();
  const entryHref = accountHome ?? '/auth?mode=register';
  const entryLabel = t(accountHome ? 'landing.study.continueAction' : 'welcome.createAccount');
  return <div className="demo-ai">
    <header><RuddyIcon size={22} /><h3>RuddyAI</h3><span>{t('demo.guidedSample')}</span></header>
    <div className="demo-ai-scroll"><div className="ruby-question"><span>{t(`ruby.mode.${mode}`)}</span><p>{t(`demo.question.${mode}`)}</p></div><SampleAnswer mode={mode} /></div>
    <div className="demo-ai-composer"><div className="ruby-input-row"><textarea className="ruby-input" rows={1} readOnly aria-label={t('demo.sampleQuestion')} value={t(`demo.question.${mode}`)} /><div className="ruddy-composer-tools"><ModeSelector popupClassName="brand-pomegranate" value={mode} onChange={setMode} disabled={!visible} /><Link to={entryHref} className="ruby-send" aria-label={accountHome ? entryLabel : t('landing.study.askOwnQuestion')} title={accountHome ? entryLabel : t('landing.study.askOwnQuestion')}><ArrowUp size={19} /></Link></div></div><div className="demo-ai-footnote"><span>{t('demo.aiHint')}</span><Link to={entryHref}>{entryLabel}</Link></div></div>
  </div>;
}
