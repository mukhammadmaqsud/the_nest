import { useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import Logo from '@/components/ui/Logo';
import { t } from '@/i18n';
import LandingHeader from './LandingHeader';
import ProductPreview from './ProductPreview';
import InstallSection from './InstallSection';
import Faq from './Faq';
import { DemoSessionProvider } from './DemoSession';
import './landing.css';

export default function LandingPage({ accountHome }: { accountHome?: string }) {
  const { hash } = useLocation();
  const entryHref = accountHome ?? '/auth?mode=register';
  const entryLabel = t(accountHome ? 'landing.study.continueAction' : 'welcome.start');
  useEffect(() => { if (hash) document.getElementById(hash.slice(1))?.scrollIntoView(); }, [hash]);
  return <DemoSessionProvider accountHome={accountHome}><div className="landing-page brand-pomegranate">
    <a href="#landing-main" className="landing-skip">{t('landing.skip')}</a>
    <LandingHeader accountHome={accountHome} />
    <main id="landing-main">
      <section id="home" className="landing-container landing-hero" aria-labelledby="landing-title">
        <div className="landing-hero-copy">
          <div><p className="landing-eyebrow">{t('landing.study.eyebrow')}</p><h1 id="landing-title">{t('landing.study.heroTitle')}</h1></div>
          <div className="landing-hero-aside"><p>{t('landing.study.heroCopy')}</p><div className="landing-hero-actions"><Link to={entryHref} className="app-button app-button-primary">{entryLabel}</Link><Link to={accountHome ?? '/auth'} className="landing-text-link">{t('Sign in')}</Link></div><p className="landing-device-note">{t('landing.study.devices')}</p></div>
        </div>
        <ProductPreview />
      </section>
      <section id="features" className="landing-container landing-tools" aria-labelledby="tools-title">
        <h2 id="tools-title">{t('landing.tools.title')}</h2>
        <ProductPreview id="tools" showcase />
      </section>
      <section id="workspace" className="landing-container landing-workspace" aria-labelledby="workspace-title">
        <div className="workspace-intro"><h2 id="workspace-title">{t('landing.workspace.title')}</h2><p>{t('landing.workspace.copy')}</p></div>
        <figure className="workspace-capture"><picture><source media="(max-width:767px)" srcSet="/landing/workspace-mobile.jpg" /><img src="/landing/workspace-desktop.jpg" alt={t('landing.workspace.alt')} width={1200} height={600} loading="lazy" decoding="async" /></picture><figcaption>{t('landing.workspace.caption')}</figcaption></figure>
        <dl className="workspace-points">{(['write', 'focus', 'ask'] as const).map(point => <div key={point}><dt>{t(`landing.workspace.${point}`)}</dt><dd>{t(`landing.workspace.${point}Copy`)}</dd></div>)}</dl>
      </section>
      <InstallSection />
      <section id="faq" className="landing-container landing-faq" aria-labelledby="faq-title"><h2 id="faq-title">{t('landing.study.faqTitle')}</h2><Faq /></section>
      <section className="landing-container landing-final" aria-labelledby="final-title"><h2 id="final-title">{t('landing.study.finalTitle')}</h2><Link to={entryHref} className="app-button app-button-primary">{entryLabel}</Link></section>
    </main>
    <footer className="landing-container landing-footer">
      <div className="landing-footer-brand"><Logo iconClassName="h-7 w-7" /><p>{t('landing.study.footerCopy')}</p><span>© {new Date().getFullYear()} AnorDesk</span></div>
      <nav aria-label={t('landing.study.information')}><a href="#features">{t('landing.features')}</a><a href="#faq">{t('welcome.faq')}</a><Link to="/marketplace">{t('course.explore')}</Link></nav>
    </footer>
  </div></DemoSessionProvider>;
}
