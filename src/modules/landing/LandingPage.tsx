import { useEffect, useState } from 'react';
import { ArrowDown, ArrowRight, BookOpen, Check, ChevronDown, ChevronRight, Download, Menu, MessageCircle, NotebookPen, Play, Plus, Send, ShieldCheck, Smartphone, Timer, X } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import Logo from '@/components/ui/Logo';
import RuddyIcon from '@/components/ui/RuddyIcon';
import { t } from '@/i18n';
import { useBackLayer } from '@/lib/useBackLayer';
import { useAppInstall } from '@/lib/useAppInstall';
import './landing.css';

const tools = [
  { id: 'notes', name: 'NorPad', icon: NotebookPen },
  { id: 'timer', name: t('Timer'), icon: Timer },
  { id: 'ai', name: 'RuddyAI', icon: RuddyIcon },
  { id: 'chat', name: 'Messenger', icon: MessageCircle },
] as const;
type Preview = typeof tools[number]['id'];

function ProductPreview() {
  const [active, setActive] = useState<Preview>('notes');
  const selected = tools.find(tool => tool.id === active)!;
  return <div className="landing-product">
    <div className="landing-product-tabs" role="tablist" aria-label={t('welcome.tryTools')}>
      {tools.map(({ id, name, icon: Icon }, index) => <button key={id} id={`preview-tab-${id}`} role="tab" aria-selected={active === id} aria-controls={`preview-${id}`} tabIndex={active === id ? 0 : -1} onClick={() => setActive(id)} onKeyDown={event => {
        let next = index;
        if (event.key === 'ArrowRight') next = (index + 1) % tools.length;
        else if (event.key === 'ArrowLeft') next = (index + tools.length - 1) % tools.length;
        else if (event.key === 'Home') next = 0;
        else if (event.key === 'End') next = tools.length - 1;
        else return;
        event.preventDefault(); setActive(tools[next].id); document.getElementById(`preview-tab-${tools[next].id}`)?.focus();
      }}><Icon size={18} /><span>{name}</span></button>)}
    </div>
    <div className="landing-preview-window">
      <div className="landing-preview-top"><span className="landing-window-dots" aria-hidden="true"><i /><i /><i /></span><span>AnorDesk <ChevronRight size={12} /> {selected.name}</span><span className="landing-demo-label">{t('welcome.example')}</span></div>
      <div className="landing-preview-body">
        <aside className="landing-preview-nav" aria-hidden="true"><Logo showText={false} iconClassName="h-7 w-7" /><div>{tools.map(({ id, icon: Icon }) => <span key={id} className={id === active ? 'is-active' : ''}><Icon size={20} /></span>)}</div><span className="landing-preview-avatar">M</span></aside>
        <div key={active} id={`preview-${active}`} role="tabpanel" aria-labelledby={`preview-tab-${active}`} tabIndex={0} className={`landing-preview-panel landing-preview-${active}`}>
          {active === 'notes' && <>
            <div className="landing-notebook-tree" aria-hidden="true"><p>{t('landing.notebooks')}</p><div className="selected"><ChevronDown size={14} /><NotebookPen size={16} />{t('welcome.sampleBook')}</div><span className="page-selected">{t('welcome.sampleTitle')}</span><span>{t('welcome.samplePage2')}</span><div><ChevronRight size={14} /><NotebookPen size={16} />{t('welcome.sampleBook2')}</div><div><ChevronRight size={14} /><NotebookPen size={16} />{t('welcome.sampleBook3')}</div><small><Plus size={14} />{t('New notebook')}</small></div>
            <article className="landing-note"><div className="landing-preview-caption"><span>{t('welcome.sampleBook')} / {t('welcome.sampleLesson')}</span><span><Check size={12} />{t('welcome.saved')}</span></div><BookOpen className="landing-note-mark" size={28} strokeWidth={1.4} /><h3>{t('welcome.sampleTitle')}</h3><p>{t('welcome.sampleNote')}</p><div className="landing-note-callout">{t('welcome.sampleRule')}</div><h4>{t('welcome.sampleTasks')}</h4><ul><li><span className="checked"><Check size={11} /></span>{t('welcome.sampleTask1')}</li><li><span />{t('welcome.sampleTask2')}</li><li><span />{t('welcome.sampleTask3')}</li></ul><div className="landing-note-bottom"><span><span className="landing-status-dot" />{t('welcome.autosave')}</span><span>NorPad</span></div></article>
          </>}
          {active === 'timer' && <div className="landing-timer-demo"><span className="landing-preview-caption">{t('welcome.timerSession')}</span><div className="landing-timer-ring"><span>{t('welcome.focus')}</span><strong>25:00</strong><span>{t('welcome.timerReady')}</span></div><span className="landing-demo-play" aria-hidden="true"><Play size={16} fill="currentColor" />{t('welcome.timerStart')}</span><p>{t('welcome.timerNote')}</p></div>}
          {active === 'ai' && <div className="landing-ai-demo"><p className="landing-preview-caption"><RuddyIcon size={16} />RuddyAI <span>Mentor</span></p><div className="landing-ai-question">{t('welcome.aiQuestion')}</div><div className="landing-ai-answer"><h3>{t('welcome.aiTitle')}</h3><p>{t('welcome.aiAnswer')}</p><div className="landing-note-callout">{t('welcome.aiRule')}</div><table><thead><tr><th>{t('welcome.aiStage')}</th><th>{t('welcome.aiResult')}</th></tr></thead><tbody><tr><td>{t('welcome.aiStage1')}</td><td>{t('welcome.aiResult1')}</td></tr><tr><td>{t('welcome.aiStage2')}</td><td>{t('welcome.aiResult2')}</td></tr></tbody></table></div><div className="landing-ai-input" aria-hidden="true"><span>{t('welcome.aiPlaceholder')}</span><ArrowRight size={16} /></div></div>}
          {active === 'chat' && <div className="landing-chat-demo"><div className="landing-chat-person"><span>D</span><div><strong>{t('welcome.chatName')}</strong><small>{t('welcome.chatContact')}</small></div><ShieldCheck size={17} /></div><p className="landing-chat-date">{t('welcome.today')}</p><div className="landing-chat-bubble">{t('welcome.chat1')}<small>14:20</small></div><div className="landing-chat-bubble own">{t('welcome.chat2')}<small>14:21 <Check size={11} /></small></div><div className="landing-chat-note"><ShieldCheck size={15} />{t('welcome.chatPrivacy')}</div><div className="landing-chat-input" aria-hidden="true"><span>{t('welcome.chatPlaceholder')}</span><Send size={16} /></div></div>}
        </div>
      </div>
    </div>
    <p className="landing-preview-help"><span className="landing-status-dot" />{t('welcome.previewHint')}</p>
  </div>;
}

export default function LandingPage() {
  const { hash } = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [installHelp, setInstallHelp] = useState(false);
  const { canInstall, installed, installing, install } = useAppInstall();
  useEffect(() => { if (hash) document.getElementById(hash.slice(1))?.scrollIntoView(); }, [hash]);
  useBackLayer(menuOpen, () => setMenuOpen(false), 20);
  const navigation = [{ href: '#features', label: t('landing.features') }, { href: '#ecosystem', label: t('welcome.how') }, { href: '#faq', label: t('welcome.faq') }];
  const start = '/auth?mode=register';
  return <div className="landing-page brand-pomegranate">
    <a href="#landing-main" className="landing-skip">{t('landing.skip')}</a>
    <header className="landing-header"><nav aria-label={t('landing.navigation')} className="landing-container landing-nav">
      <Link to="/" aria-label="AnorDesk"><Logo iconClassName="h-9 w-9" /></Link>
      <div className="landing-desktop-nav">{navigation.map(item => <Link to={item.href} key={item.href}>{item.label}</Link>)}</div>
      <div className="landing-nav-actions"><Link to="/auth" className="landing-login">{t('Sign in')}</Link><Link to={start} className="app-button app-button-primary landing-nav-start">{t('welcome.start')}</Link><button className="app-icon-button landing-menu-toggle" aria-label={t('landing.menu')} aria-controls="landing-mobile-menu" aria-expanded={menuOpen} onClick={() => setMenuOpen(value => !value)}>{menuOpen ? <X size={20} /> : <Menu size={20} />}</button></div>
    </nav>
    {menuOpen && <nav id="landing-mobile-menu" aria-label={t('Mobile navigation')} className="landing-container landing-mobile-menu">{navigation.map(item => <Link key={item.href} to={item.href} onClick={() => setMenuOpen(false)}>{item.label}</Link>)}<Link to={start}>{t('welcome.createAccount')}<ArrowRight size={16} /></Link></nav>}
    </header>
    <main id="landing-main">
      <section id="home" className="landing-container landing-hero">
        <div className="landing-hero-copy"><div><p className="landing-eyebrow"><span />{t('welcome.eyebrow')}</p><h1>{t('welcome.title1')}<br /><span>{t('welcome.title2')}</span></h1></div><div className="landing-hero-aside"><p>{t('welcome.intro')}</p><div className="landing-hero-actions"><Link to={start} className="app-button app-button-primary">{t('welcome.createAccount')}<ArrowRight size={17} /></Link><a href="#features" className="landing-text-link">{t('landing.explore')}<ArrowDown size={16} /></a></div><p className="landing-device-note"><Smartphone size={14} />{t('landing.devices')}</p></div></div>
        <ProductPreview />
      </section>
      <section id="features" className="landing-container landing-section">
        <div className="landing-section-heading"><div><p className="landing-kicker">{t('welcome.toolsKicker')}</p><h2>{t('welcome.toolsTitle')}</h2></div><p>{t('welcome.toolsIntro')}</p></div>
        <div className="landing-tools">{tools.map(({ id, icon: Icon, name }) => <article key={id}><span className={`landing-tool-icon tool-${id}`}><Icon size={23} strokeWidth={1.6} /></span><h3>{name}</h3><p>{t(`welcome.${id}Description`)}</p><ul>{([1, 2] as const).map(index => <li key={index}><Check size={14} />{t(`welcome.${id}Detail${index}`)}</li>)}</ul></article>)}</div>
      </section>
      <section id="ecosystem" className="landing-container landing-section landing-workflow">
        <div><p className="landing-kicker">{t('welcome.how')}</p><h2>{t('welcome.workflowTitle')}</h2><p className="landing-section-intro">{t('welcome.workflowIntro')}</p><Link to="/marketplace" className="app-button app-button-secondary">{t('course.explore')}<ArrowRight size={16} /></Link></div>
        <div className="landing-steps">{([{ icon: BookOpen, id: 'watch' }, { icon: NotebookPen, id: 'write' }, { icon: RuddyIcon, id: 'practice' }] as const).map(({ icon: Icon, id }, index) => <article key={id}><span className="landing-step-icon"><Icon size={21} /></span><div><span className="landing-step-number">0{index + 1}</span><h3>{t(`welcome.${id}Title`)}</h3><p>{t(`welcome.${id}Body`)}</p></div></article>)}</div>
      </section>
      <section id="about" className="landing-container landing-section landing-about"><div><p className="landing-kicker">{t('welcome.aboutKicker')}</p><h2>{t('welcome.aboutTitle')}</h2></div><div><p>{t('welcome.aboutBody')}</p><p id="rooms" className="landing-future-note">{t('welcome.roomsNote')}</p></div></section>
      <section id="install" className="landing-container landing-section"><div className="landing-install-panel"><div className="landing-install-art" aria-hidden="true"><div className="landing-phone"><div className="landing-phone-speaker" /><Logo showText={false} iconClassName="h-12 w-12" /><span>AnorDesk</span><div><NotebookPen size={19} /><Timer size={19} /><RuddyIcon size={19} /></div><i /></div><span className="landing-install-orbit"><Download size={23} /></span></div><div className="landing-install-copy"><p className="landing-kicker">{t('welcome.installKicker')}</p><h2>{t('welcome.installTitle')}</h2><p>{t('welcome.installBody')}</p><div className="landing-install-actions">{installed ? <Link to="/app" className="app-button app-button-primary">{t('welcome.openApp')}<ArrowRight size={16} /></Link> : <button type="button" className="app-button app-button-primary" disabled={installing} aria-expanded={canInstall ? undefined : installHelp} aria-controls={canInstall ? undefined : 'install-instructions'} onClick={() => { if (canInstall) void install(); else setInstallHelp(value => !value); }}><Download size={17} />{t(installing ? 'welcome.installing' : 'welcome.install')}</button>}<span><Smartphone size={14} />Android, iOS, Windows, macOS</span></div>{installHelp && <div id="install-instructions" className="landing-install-help"><p><strong>iPhone / iPad</strong>{t('welcome.installIos')}</p><p><strong>Android / {t('welcome.computer')}</strong>{t('welcome.installOther')}</p><small>{t('welcome.installBrowserNote')}</small></div>}</div></div></section>
      <section id="faq" className="landing-container landing-section landing-faq"><div><p className="landing-kicker">{t('welcome.faq')}</p><h2>{t('welcome.faqTitle')}</h2></div><div>{([1, 2, 3, 4, 5] as const).map(index => <details key={index}><summary>{t(`welcome.faq${index}Question`)}<Plus size={18} /></summary><p>{t(`welcome.faq${index}Answer`)}</p></details>)}</div></section>
      <section className="landing-container landing-final"><span className="landing-final-mark" aria-hidden="true"><Logo showText={false} iconClassName="h-14 w-14" /></span><h2>{t('welcome.finalTitle')}</h2><p>{t('welcome.finalBody')}</p><Link to={start} className="app-button app-button-primary">{t('welcome.createAccount')}<ArrowRight size={17} /></Link></section>
    </main>
    <footer className="landing-container landing-footer"><div><Logo iconClassName="h-7 w-7" /><span>© {new Date().getFullYear()} AnorDesk</span></div><nav aria-label={t('welcome.footerNavigation')}><a href="#about">{t('landing.about')}</a><Link to="/marketplace">{t('Marketplace')}</Link><Link to="/auth">{t('Sign in')}</Link></nav></footer>
  </div>;
}
