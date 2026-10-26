import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { t } from '@/i18n';
import { Reveal } from './LandingMotion';

export default function HowToStart({ accountHome }: { accountHome?: string }) {
  return <section id="workspace" className="landing-container landing-how" aria-labelledby="how-title">
    <Reveal className="landing-how-heading"><div><p className="landing-eyebrow">{t('welcome.how')}</p><h2 id="how-title"><span className="landing-desktop-copy">{t('landing.new.howTitle')}</span><span className="landing-mobile-copy">{t('welcome.how')}</span></h2></div><Link to={accountHome ?? '/auth?mode=register'} className="landing-text-link">{t(accountHome ? 'landing.study.continueAction' : 'welcome.start')}<ArrowRight size={18} aria-hidden="true" /></Link></Reveal>
    <ol className="landing-steps">{([1, 2, 3] as const).map((step, index) => <li key={step}><Reveal delay={index * 100}><span className="landing-step-number" aria-hidden="true">0{step}</span><h3>{t(`landing.new.step${step}`)}</h3><p>{t(`landing.new.step${step}Copy`)}</p></Reveal></li>)}</ol>
  </section>;
}
