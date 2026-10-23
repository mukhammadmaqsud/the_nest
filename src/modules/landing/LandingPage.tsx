import { useState } from 'react';
import RuddyIcon from '@/components/ui/RuddyIcon';
import { ArrowRight, BookOpen, Menu, MessageCircle, NotebookPen, Timer, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import Logo from '@/components/ui/Logo';
import { t } from '@/i18n';
import { useBackLayer } from '@/lib/useBackLayer';

export default function LandingPage() {
  const [menuOpen, setMenuOpen] = useState(false);
  useBackLayer(menuOpen, () => setMenuOpen(false), 20);
  const navigation = [{ href:'#features', label:t('landing.features') }, { href:'#ecosystem', label:t('landing.ecosystemNav') }, { href:'#about', label:t('landing.about') }];
  return <div className="landing-page brand-pomegranate">
    <a href="#landing-main" className="sr-only z-50 rounded-lg bg-accent p-3 text-white focus:not-sr-only focus:fixed focus:left-4 focus:top-4">{t('landing.skip')}</a>
    <header className="landing-header"><nav aria-label={t('landing.navigation')} className="landing-container flex min-h-20 items-center justify-between gap-4">
      <Link to="/" aria-label="AnorDesk"><Logo iconClassName="h-9 w-9" /></Link>
      <div className="hidden items-center gap-7 md:flex">{navigation.map(item => <a href={item.href} key={item.href} className="text-sm text-zinc-400 hover:text-white">{item.label}</a>)}</div>
      <div className="flex items-center gap-2"><Link to="/auth" className="app-button app-button-secondary">{t('Sign in')}</Link><button className="app-icon-button md:hidden" aria-label={t('landing.menu')} aria-controls="landing-mobile-menu" aria-expanded={menuOpen} onClick={() => setMenuOpen(value => !value)}>{menuOpen ? <X size={20} /> : <Menu size={20} />}</button></div>
    </nav>
    {menuOpen && <nav id="landing-mobile-menu" aria-label={t('Mobile navigation')} className="landing-container grid gap-1 pb-4 md:hidden">{navigation.map(item => <a key={item.href} href={item.href} onClick={() => setMenuOpen(false)} className="rounded-lg px-2 py-3 text-sm text-zinc-300">{item.label}</a>)}</nav>}
    </header>
    <main id="landing-main">
      <section id="home" className="landing-container landing-hero">
        <div><h1>{t('design.landingTitle')}</h1><p className="mt-6 max-w-md text-base leading-8 text-zinc-400">{t('design.landingIntro')}</p><div className="mt-8 flex flex-wrap gap-3"><Link to="/auth" className="app-button app-button-primary">{t('landing.start')}<ArrowRight size={16} /></Link><Link to="/marketplace" className="app-button app-button-secondary">{t('course.explore')}</Link></div><p className="mt-5 text-xs text-zinc-500">{t('landing.devices')}</p></div>
        <div className="landing-study-preview" aria-label={t('landing.preview')}>
          <div className="flex items-center justify-between border-b border-white/10 pb-4 text-xs text-zinc-400"><span className="flex items-center gap-2"><NotebookPen size={16} />NorPad</span><span>{t('landing.preview')}</span></div>
          <p className="mt-7 text-xs text-zinc-500">{t('design.previewNotebook')}</p><h2 className="mt-2 text-2xl font-medium">{t('design.previewPage')}</h2><p className="mt-5 text-sm leading-7 text-zinc-300">{t('design.previewNotes')}</p>
          <ul className="mt-5 space-y-3 text-sm text-zinc-400">{(['design.previewStep1','design.previewStep2','design.previewStep3'] as const).map(key => <li key={key} className="flex items-center gap-3"><span className="h-3.5 w-3.5 rounded-sm border border-zinc-500" aria-hidden="true" />{t(key)}</li>)}</ul>
          <div className="mt-8 flex items-center justify-between border-t border-white/10 pt-5"><span className="flex items-center gap-2 text-xs text-zinc-400"><Timer size={16} />{t('landing.focusTimer')}</span><span className="text-3xl font-medium tabular-nums tracking-tight">25:00</span></div>
        </div>
      </section>
      <section id="features" className="landing-container landing-section"><h2>{t('design.toolsTitle')}</h2><div className="landing-tools mt-8">{[
        { icon:NotebookPen, name:'NorPad', description:t('design.notesIntro') },
        { icon:Timer, name:t('Timer'), description:t('design.timerIntro') },
        { icon:RuddyIcon, name:'RuddyAI', description:t('design.rubyIntro') },
        { icon:MessageCircle, name:'Messenger', description:t('design.messengerIntro') },
      ].map(({ icon:Icon, name, description }) => <article key={name}><Icon size={23} strokeWidth={1.5} className="mb-5 text-zinc-400" /><h3 className="text-base font-medium">{name}</h3><p className="mt-3 text-sm leading-7 text-zinc-400">{description}</p></article>)}</div></section>
      <section id="ecosystem" className="landing-container landing-section grid gap-8 md:grid-cols-2"><div><BookOpen size={24} className="mb-5 text-zinc-400" /><h2>{t('design.coursesTitle')}</h2></div><div><p className="max-w-lg text-base leading-8 text-zinc-400">{t('course.catalogIntro')}</p><Link to="/marketplace" className="app-button app-button-secondary mt-5">{t('course.explore')}<ArrowRight size={16} /></Link><p id="rooms" className="mt-8 text-sm leading-7 text-zinc-500">{t('design.roomsNote')}</p></div></section>
      <section id="about" className="landing-container landing-section grid gap-8 md:grid-cols-2"><h2>{t('design.aboutTitle')}</h2><p className="max-w-lg text-base leading-8 text-zinc-400">{t('design.aboutBody')}</p></section>
      <section className="landing-container landing-section flex flex-wrap items-center justify-between gap-6"><h2>{t('design.startTitle')}</h2><Link to="/auth" className="app-button app-button-primary">{t('landing.start')}<ArrowRight size={16} /></Link></section>
    </main>
    <footer className="landing-container flex flex-wrap items-center justify-between gap-4 border-t border-white/10 py-7 text-xs text-zinc-500"><span>© {new Date().getFullYear()} AnorDesk</span><div className="flex gap-6"><Link to="/marketplace">{t('Marketplace')}</Link><Link to="/auth">{t('Sign in')}</Link></div></footer>
  </div>;
}
