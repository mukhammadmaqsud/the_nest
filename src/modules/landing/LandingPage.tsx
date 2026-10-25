import { useEffect, useState } from 'react';
import { ArrowDown } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import Logo from '@/components/ui/Logo';
import { t } from '@/i18n';
import LandingHeader from './LandingHeader';
import ProductPreview from './ProductPreview';
import StudyWorkflow from './StudyWorkflow';
import { NotesStory, FocusAndUnderstanding, CommunicationStory } from './ProductStories';
import OneDesk from './OneDesk';
import InstallSection from './InstallSection';
import Faq from './Faq';
import type { PreviewTool } from './previewTools';
import { DemoSessionProvider } from './DemoSession';
import './landing.css';

export default function LandingPage({ accountHome }: { accountHome?: string }) {
  const { hash } = useLocation();
  const entryHref = accountHome ?? '/auth?mode=register';
  const entryLabel = t(accountHome ? 'landing.study.continueAction' : 'welcome.start');
  const [active, setActive] = useState<PreviewTool>('notes');
  useEffect(() => { if (hash) document.getElementById(hash.slice(1))?.scrollIntoView(); }, [hash]);
  const selectTool = (tool: PreviewTool) => {
    setActive(tool);
    document.getElementById(`preview-tab-${tool}`)?.focus({ preventScroll: true });
    document.getElementById('product')?.scrollIntoView({ block: 'start' });
  };
  return <DemoSessionProvider accountHome={accountHome}><div className="landing-page brand-pomegranate">
    <a href="#landing-main" className="landing-skip">{t('landing.skip')}</a>
    <LandingHeader accountHome={accountHome} />
    <main id="landing-main">
      <section id="home" className="landing-container landing-hero" aria-labelledby="landing-title">
        <div className="landing-hero-copy">
          <div><p className="landing-eyebrow">{t('landing.study.eyebrow')}</p><h1 id="landing-title">{t('landing.study.heroTitle')}</h1></div>
          <div className="landing-hero-aside"><p>{t('landing.study.heroCopy')}</p><div className="landing-hero-actions"><Link to={entryHref} className="app-button app-button-primary">{entryLabel}</Link><a href="#product" className="landing-text-link">{t('landing.study.seeProduct')}<ArrowDown size={16} aria-hidden="true" /></a></div><p className="landing-device-note">{t('landing.study.devices')}</p></div>
        </div>
        <div id="product"><ProductPreview value={active} onChange={setActive} /></div>
      </section>
      <StudyWorkflow />
      <NotesStory />
      <FocusAndUnderstanding />
      <CommunicationStory />
      <OneDesk active={active} onSelect={selectTool} />
      <InstallSection />
      <section id="faq" className="landing-container study-faq" aria-labelledby="faq-title"><div><h2 id="faq-title">{t('landing.study.faqTitle')}</h2><Faq /></div></section>
      <section className="landing-container landing-final" aria-labelledby="final-title"><h2 id="final-title">{t('landing.study.finalTitle')}</h2><p>{t('landing.study.finalCopy')}</p><Link to={entryHref} className="app-button app-button-primary">{entryLabel}</Link></section>
    </main>
    <footer className="landing-container landing-footer">
      <div className="landing-footer-brand"><Logo iconClassName="h-8 w-8" /><p>{t('landing.study.footerCopy')}</p><span>© {new Date().getFullYear()} AnorDesk</span></div>
      <nav aria-label={t('landing.study.productLinks')}><p>{t('landing.study.productLinks')}</p><a href="#features">{t('landing.features')}</a><a href="#norpad">NorPad</a><a href="#ruddy">RuddyAI</a></nav>
      <nav aria-label={t('landing.study.information')}><p>{t('landing.study.information')}</p><a href="#about">{t('landing.about')}</a><a href="#faq">{t('welcome.faq')}</a><Link to="/marketplace">{t('Marketplace')}</Link></nav>
    </footer>
  </div></DemoSessionProvider>;
}
