import { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowRight, BookOpen, Check, Download, Menu, NotebookPen, Smartphone, X } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import Logo from '@/components/ui/Logo';
import RuddyIcon from '@/components/ui/RuddyIcon';
import { t } from '@/i18n';
import { useBackLayer } from '@/lib/useBackLayer';
import { useAppInstall } from '@/lib/useAppInstall';
import { motion, MotionConfig, useReducedMotion, useScroll } from 'framer-motion';
import ProductPreview from './ProductPreview';
import { previewTools as tools } from './previewTools';
import PhonePreview from './PhonePreview';
import Faq from './Faq';
import { Collapse, Reveal } from './LandingMotion';
import './landing.css';

export default function LandingPage() {
  const { hash } = useLocation();
  const root = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const { scrollYProgress } = useScroll({ container: root });
  const [menuOpen, setMenuOpen] = useState(false);
  const [installHelp, setInstallHelp] = useState(false);
  const { canInstall, installed, installing, install } = useAppInstall();
  useEffect(() => { if (hash) document.getElementById(hash.slice(1))?.scrollIntoView(); }, [hash]);
  useBackLayer(menuOpen, () => setMenuOpen(false), 20);
  const navigation = [{ href: '#features', label: t('landing.features') }, { href: '#ecosystem', label: t('welcome.how') }, { href: '#faq', label: t('welcome.faq') }];
  const start = '/auth?mode=register';
  return <MotionConfig reducedMotion="user"><div ref={root} className="landing-page brand-pomegranate">
    <a href="#landing-main" className="landing-skip">{t('landing.skip')}</a>
    <header className="landing-header"><motion.div className="landing-reading-progress" style={{ scaleX: scrollYProgress }} aria-hidden="true" /><nav aria-label={t('landing.navigation')} className="landing-container landing-nav">
      <Link to="/" aria-label="AnorDesk"><Logo iconClassName="h-9 w-9" /></Link>
      <div className="landing-desktop-nav">{navigation.map(item => <Link to={item.href} key={item.href}>{item.label}</Link>)}</div>
      <div className="landing-nav-actions"><Link to="/auth" className="landing-login">{t('Sign in')}</Link><Link to={start} className="app-button app-button-primary landing-nav-start">{t('welcome.start')}</Link><button className="app-icon-button landing-menu-toggle" aria-label={t('landing.menu')} aria-controls="landing-mobile-menu" aria-expanded={menuOpen} onClick={() => setMenuOpen(value => !value)}>{menuOpen ? <X size={20} /> : <Menu size={20} />}</button></div>
    </nav>
    <Collapse open={menuOpen} id="landing-mobile-collapse" className="landing-mobile-collapse"><nav id="landing-mobile-menu" aria-label={t('Mobile navigation')} className="landing-container landing-mobile-menu">{navigation.map(item => <Link key={item.href} to={item.href} onClick={() => setMenuOpen(false)}>{item.label}</Link>)}<Link to={start}>{t('welcome.createAccount')}<ArrowRight size={16} /></Link></nav></Collapse>
    </header>
    <main id="landing-main">
      <section id="home" className="landing-container landing-hero">
        <motion.div className="landing-hero-copy" initial={reduced ? false : { opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reduced ? 0 : 0.8, ease: [0.22, 1, 0.36, 1] }}><div><p className="landing-eyebrow"><span />{t('welcome.eyebrow')}</p><h1>{t('welcome.title1')}<br /><span>{t('welcome.title2')}</span></h1></div><div className="landing-hero-aside"><p>{t('welcome.intro')}</p><div className="landing-hero-actions"><Link to={start} className="app-button app-button-primary">{t('welcome.createAccount')}<ArrowRight size={17} /></Link><a href="#features" className="landing-text-link">{t('landing.explore')}<ArrowDown size={16} /></a></div><p className="landing-device-note"><Smartphone size={14} />{t('landing.devices')}</p></div></motion.div>
        <Reveal delay={0.15}><ProductPreview /></Reveal>
      </section>
      <section id="features" className="landing-container landing-section">
        <Reveal className="landing-section-heading"><div><p className="landing-kicker">{t('welcome.toolsKicker')}</p><h2>{t('welcome.toolsTitle')}</h2></div><p>{t('welcome.toolsIntro')}</p></Reveal>
        <div className="landing-tools">{tools.map(({ id, icon: Icon, name }, index) => <Reveal key={id} delay={index * 0.09}><article><span className={`landing-tool-icon tool-${id}`}><Icon size={23} strokeWidth={1.6} /></span><h3>{name}</h3><p>{t(`welcome.${id}Description`)}</p><ul>{([1, 2] as const).map(index => <li key={index}><Check size={14} />{t(`welcome.${id}Detail${index}`)}</li>)}</ul></article></Reveal>)}</div>
      </section>
      <section id="ecosystem" className="landing-container landing-section landing-workflow">
        <Reveal><p className="landing-kicker">{t('welcome.how')}</p><h2>{t('welcome.workflowTitle')}</h2><p className="landing-section-intro">{t('welcome.workflowIntro')}</p><Link to="/marketplace" className="app-button app-button-secondary">{t('course.explore')}<ArrowRight size={16} /></Link></Reveal>
        <div className="landing-steps">{([{ icon: BookOpen, id: 'watch' }, { icon: NotebookPen, id: 'write' }, { icon: RuddyIcon, id: 'practice' }] as const).map(({ icon: Icon, id }, index) => <Reveal key={id} delay={index * 0.1}><article><span className="landing-step-icon"><Icon size={21} /></span><div><span className="landing-step-number">0{index + 1}</span><h3>{t(`welcome.${id}Title`)}</h3><p>{t(`welcome.${id}Body`)}</p></div></article></Reveal>)}</div>
      </section>
      <section id="about" className="landing-container landing-section landing-about"><div><p className="landing-kicker">{t('welcome.aboutKicker')}</p><h2>{t('welcome.aboutTitle')}</h2></div><div><p>{t('welcome.aboutBody')}</p><p id="rooms" className="landing-future-note">{t('welcome.roomsNote')}</p></div></section>
      <section id="install" className="landing-container landing-section"><Reveal className="landing-install-panel"><PhonePreview /><div className="landing-install-copy"><p className="landing-kicker">{t('welcome.installKicker')}</p><h2>{t('welcome.installTitle')}</h2><p>{t('welcome.installBody')}</p><div className="landing-install-actions">{installed ? <Link to="/app" className="app-button app-button-primary">{t('welcome.openApp')}<ArrowRight size={16} /></Link> : <button type="button" className="app-button app-button-primary" disabled={installing} aria-expanded={canInstall ? undefined : installHelp} aria-controls={canInstall ? undefined : 'install-instructions'} onClick={() => { if (canInstall) void install(); else setInstallHelp(value => !value); }}><Download size={17} />{t(installing ? 'welcome.installing' : 'welcome.install')}</button>}<span><Smartphone size={14} />Android, iOS, Windows, macOS</span></div><Collapse open={installHelp} id="install-instructions"><div className="landing-install-help"><p><strong>iPhone / iPad</strong>{t('welcome.installIos')}</p><p><strong>Android / {t('welcome.computer')}</strong>{t('welcome.installOther')}</p><small>{t('welcome.installBrowserNote')}</small></div></Collapse></div></Reveal></section>
      <section id="faq" className="landing-container landing-section landing-faq"><Reveal><p className="landing-kicker">{t('welcome.faq')}</p><h2>{t('welcome.faqTitle')}</h2></Reveal><Reveal delay={0.1}><Faq /></Reveal></section>
      <section className="landing-container"><Reveal className="landing-final"><span className="landing-final-mark" aria-hidden="true"><Logo showText={false} iconClassName="h-14 w-14" /></span><h2>{t('welcome.finalTitle')}</h2><p>{t('welcome.finalBody')}</p><Link to={start} className="app-button app-button-primary">{t('welcome.createAccount')}<ArrowRight size={17} /></Link></Reveal></section>
    </main>
    <footer className="landing-container landing-footer"><div><Logo iconClassName="h-7 w-7" /><span>© {new Date().getFullYear()} AnorDesk</span></div><nav aria-label={t('welcome.footerNavigation')}><a href="#about">{t('landing.about')}</a><Link to="/marketplace">{t('Marketplace')}</Link><Link to="/auth">{t('Sign in')}</Link></nav></footer>
  </div></MotionConfig>;
}
