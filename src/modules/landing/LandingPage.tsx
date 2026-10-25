import { useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import Logo from '@/components/ui/Logo';
import { t } from '@/i18n';
import LandingHeader from './LandingHeader';
import InstallSection from './InstallSection';
import Faq from './Faq';
import { Reveal } from './LandingMotion';
import './landing.css';

const tools = [{ id: 'notes', name: 'NorPad' }, { id: 'timer', name: 'Timer' }, { id: 'ai', name: 'RuddyAI' }, { id: 'chat', name: 'Messenger' }] as const;

export default function LandingPage({ accountHome }: { accountHome?: string }) {
  const { hash } = useLocation();
  const entryHref = accountHome ?? '/auth?mode=register';
  const entryLabel = t(accountHome ? 'landing.study.continueAction' : 'welcome.start');
  useEffect(() => { if (hash) document.getElementById(hash.slice(1))?.scrollIntoView(); }, [hash]);
  return <div className="landing-page brand-pomegranate">
    <a href="#landing-main" className="landing-skip">{t('landing.skip')}</a>
    <LandingHeader accountHome={accountHome} />
    <main id="landing-main">
      <section id="home" className="landing-container landing-hero" aria-labelledby="landing-title">
        <div className="landing-hero-copy">
          <p className="landing-eyebrow">{t('landing.study.eyebrow')}</p>
          <h1 id="landing-title">{t('landing.study.heroTitle')}</h1>
          <p className="landing-hero-description">{t('landing.study.heroCopy')}</p>
          <div className="landing-hero-actions"><Link to={entryHref} className="app-button app-button-primary">{entryLabel}</Link><Link to={accountHome ?? '/auth'} className="app-button app-button-secondary">{t('Sign in')}</Link></div>
          <p className="landing-device-note">{t('landing.study.devices')}</p>
        </div>
        <figure id="workspace" className="landing-product-image"><picture><source media="(max-width:767px)" srcSet="/landing/workspace-mobile.jpg" width={390} height={500} /><img src="/landing/workspace-desktop.jpg" alt={t('landing.workspace.alt')} width={1200} height={600} fetchPriority="high" decoding="async" /></picture><figcaption>{t('landing.workspace.caption')}</figcaption></figure>
      </section>
      <section id="features" className="landing-container landing-tools" aria-labelledby="tools-title">
        <h2 id="tools-title">{t('landing.tools.title')}</h2>
        <dl className="landing-tool-list">{tools.map((tool, index) => <Reveal key={tool.id} className="landing-tool-row" delay={index * 80}><dt>{tool.name}</dt><dd>{t(`landing.tools.${tool.id}`)}</dd></Reveal>)}</dl>
      </section>
      <Reveal><InstallSection /></Reveal>
      <section id="faq" className="landing-container landing-faq" aria-labelledby="faq-title"><h2 id="faq-title">{t('landing.study.faqTitle')}</h2><Faq /></section>
      <Reveal><section className="landing-container landing-final" aria-labelledby="final-title"><h2 id="final-title">{t('landing.study.finalTitle')}</h2><Link to={entryHref} className="app-button app-button-primary">{entryLabel}</Link></section></Reveal>
    </main>
    <footer className="landing-container landing-footer">
      <div className="landing-footer-brand"><Logo iconClassName="h-7 w-7" /><p>{t('landing.study.footerCopy')}</p><span>© {new Date().getFullYear()} AnorDesk</span></div>
      <nav aria-label={t('landing.study.information')}><a href="#features">{t('landing.features')}</a><a href="#faq">{t('welcome.faq')}</a><Link to="/marketplace">{t('course.explore')}</Link></nav>
    </footer>
  </div>;
}
