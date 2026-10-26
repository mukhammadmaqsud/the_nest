import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import Logo from '@/components/ui/Logo';
import { t } from '@/i18n';
import LandingHeader from './LandingHeader';
import InstallSection from './InstallSection';
import LandingHero from './LandingHero';
import ToolShowcase from './ToolShowcase';
import HowToStart from './HowToStart';
import Faq from './Faq';
import { Reveal } from './LandingMotion';
import './landing.css';

export default function LandingPage({ accountHome }: { accountHome?: string }) {
  const { hash } = useLocation();
  const [motion, setMotion] = useState(false);
  useEffect(() => {
    const preference = matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setMotion(!preference.matches);
    update(); preference.addEventListener('change', update);
    return () => preference.removeEventListener('change', update);
  }, []);
  useEffect(() => { if (hash) document.getElementById(hash.slice(1))?.scrollIntoView(); }, [hash]);
  return <div className="landing-page brand-pomegranate" data-motion={motion}>
    <a href="#landing-main" className="landing-skip">{t('landing.skip')}</a>
    <LandingHeader accountHome={accountHome} />
    <main id="landing-main">
      <LandingHero accountHome={accountHome} motion={motion} onToggleMotion={() => setMotion(value => !value)} />
      <ToolShowcase motion={motion} />
      <HowToStart accountHome={accountHome} />
      <Reveal><InstallSection accountHome={accountHome} /></Reveal>
      <section id="faq" className="landing-container landing-faq" aria-labelledby="faq-title">
        <h2 id="faq-title">{t('landing.study.faqTitle')}</h2>
        <Faq />
      </section>
    </main>
    <footer className="landing-container landing-footer">
      <div className="landing-footer-brand"><Logo iconClassName="h-7 w-7" /><p>{t('landing.study.footerCopy')}</p><span>© {new Date().getFullYear()} AnorDesk</span></div>
      <nav aria-label={t('landing.study.information')}><a href="#features">{t('landing.features')}</a><a href="#workspace">{t('welcome.how')}</a><a href="#install">{t('landing.new.download')}</a><a href="#faq">{t('welcome.faq')}</a><Link to="/marketplace">{t('landing.new.courses')}</Link><Link to={accountHome ?? '/auth'}>{t('Sign in')}</Link></nav>
    </footer>
  </div>;
}
