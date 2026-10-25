import { t } from '@/i18n';
import TimerPreview from './TimerPreview';
import AIPreview from './AIPreview';
import ChatPreview from './ChatPreview';
import { useDemoVisibility } from './useDemoVisibility';

export function NotesStory() {
  return <section id="features" className="landing-container notes-story" aria-labelledby="norpad">
    <div className="notes-intro"><p className="landing-tool-name">NorPad</p><h2 id="norpad">{t('landing.study.notesTitle')}</h2><p>{t('landing.study.notesCopy')}</p></div>
    <div className="notes-proof">
      <figure className="notes-capture"><picture><source media="(max-width:767px)" srcSet="/landing/norpad-mobile-study.jpg" /><img src="/landing/norpad-desktop.jpg" alt={t('landing.study.notesAlt')} width={1040} height={800} loading="lazy" decoding="async" /></picture><figcaption>{t('landing.study.notesCaption')}</figcaption></figure>
      <dl className="notes-details">{(['books', 'pages', 'format'] as const).map(key => <div key={key}><dt>{t(`landing.study.notes.${key}`)}</dt><dd>{t(`landing.study.notes.${key}Copy`)}</dd></div>)}</dl>
    </div>
  </section>;
}

export function FocusAndUnderstanding() {
  const { ref: timerRef, visible: timerVisible } = useDemoVisibility();
  const { ref: aiRef, visible: aiVisible } = useDemoVisibility();
  return <section className="landing-container focus-understanding" aria-label={t('landing.study.focusSection')}>
    <article className="focus-story"><p className="landing-tool-name">Timer</p><h2 id="timer">{t('landing.study.timerTitle')}</h2><p className="story-copy">{t('landing.study.timerCopy')}</p><div ref={timerRef} className="landing-story-demo landing-product story-timer"><TimerPreview visible={timerVisible} /></div></article>
    <article className="understanding-story"><p className="landing-tool-name">RuddyAI</p><h2 id="ruddy">{t('landing.study.aiTitle')}</h2><p className="story-copy">{t('landing.study.aiCopy')}</p><div ref={aiRef} className="landing-story-demo landing-product story-ai"><AIPreview visible={aiVisible} /></div><p className="story-caption">{t('landing.study.aiCaption')}</p></article>
  </section>;
}

export function CommunicationStory() {
  return <section className="landing-container communication-story" aria-labelledby="messenger">
    <div className="communication-copy"><p className="landing-tool-name">Messenger</p><h2 id="messenger">{t('landing.study.chatTitle')}</h2><p className="story-copy">{t('landing.study.chatCopy')}</p></div>
    <div className="landing-story-demo landing-product story-chat"><ChatPreview /></div>
  </section>;
}
