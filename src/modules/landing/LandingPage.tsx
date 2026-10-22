import { useRef, useState, type CSSProperties } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowRight, ArrowUpRight, Check, Globe2, Menu, NotebookPen, ShoppingBag, Timer, Users, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import Logo from '@/components/ui/Logo';
import { t } from '@/i18n';
import { useBackLayer } from '@/lib/useBackLayer';

const brand = { '--accent': '#be123c', '--accent-hex': '#be123c', '--accent-rgb': '190 18 60', '--accent-text': '#fda4af' } as CSSProperties;
const cta = 'motion-press inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#be123c] px-6 text-sm font-semibold text-white transition duration-300 hover:bg-[#9f1239] hover:shadow-[0_0_24px_rgba(190,18,60,0.25)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#be123c] motion-reduce:transition-none';

const navigation = [{ href: '#home', label: 'Home' }, { href: '#features', label: 'Features' }, { href: '#rooms', label: 'Rooms' }, { href: '#ecosystem', label: t('landing.ecosystemNav') }];

export default function LandingPage() {
  const [menuOpen, setMenuOpen] = useState(false);
  useBackLayer(menuOpen, () => setMenuOpen(false), 20);
  const scrollRoot = useRef<HTMLDivElement>(null);
  const reducedMotion = useReducedMotion();
  // The app body doesn't scroll; observe this page's own scroll viewport.
  const reveal = (delay = 0) => ({
    initial: reducedMotion ? false as const : { opacity: 0.72 },
    whileInView: { opacity: 1 },
    viewport: { root: scrollRoot, once: true, amount: 0.15 },
    transition: { duration: reducedMotion ? 0 : 0.2, delay: reducedMotion ? 0 : Math.min(delay, 0.08), ease: 'easeOut' as const },
  });
  return <div ref={scrollRoot} style={brand} className="brand-pomegranate h-[100dvh] w-full overflow-y-auto scroll-smooth bg-[#080909] text-zinc-100 selection:bg-[#be123c]/20 motion-reduce:scroll-auto">
    <a href="#landing-main" className="sr-only z-50 rounded-lg bg-[#be123c] p-3 text-white focus:not-sr-only focus:fixed focus:left-4 focus:top-4">{t('landing.skip')}</a>
    <header className="sticky top-0 z-40 border-b border-white/[0.06] bg-[#080909]/85 backdrop-blur-xl">
      <nav aria-label={t('landing.navigation')} className="mx-auto flex h-16 md:h-20 max-w-6xl items-center justify-between px-5 sm:px-8">
        <Link to="/" aria-label="AnorDesk"><Logo /></Link>
        <div className="hidden items-center gap-8 md:flex">{navigation.map(item => <a key={item.href} href={item.href} className="text-sm text-zinc-400 transition hover:text-[#fda4af] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#be123c]">{item.label}</a>)}</div>
        <div className="flex items-center gap-2">
          <Link to="/marketplace" className="hidden min-h-11 items-center px-3 text-sm text-zinc-300 sm:inline-flex">{t('Marketplace')}</Link><Link to="/auth" className="motion-press inline-flex min-h-11 items-center gap-2 rounded-full border border-white/15 px-5 text-sm font-medium transition hover:border-[#be123c]/50 hover:bg-white/5">{t('Sign in')}<ArrowUpRight size={15} /></Link>
          <button type="button" onClick={() => setMenuOpen(value => !value)} aria-expanded={menuOpen} aria-controls="landing-mobile-menu" aria-label={t('landing.menu')} className="flex h-11 w-11 items-center justify-center rounded-full border border-white/10 text-zinc-300 md:hidden">{menuOpen ? <X size={19} /> : <Menu size={19} />}</button>
        </div>
      </nav>
      <div id="landing-mobile-menu" inert={!menuOpen} className={`grid transition-[grid-template-rows,opacity] duration-300 motion-reduce:transition-none md:hidden ${menuOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}><div className="overflow-hidden"><nav aria-label={t('Mobile navigation')} className="grid grid-cols-2 gap-2 border-t border-white/5 px-5 py-4">{navigation.map(item => <a key={item.href} href={item.href} onClick={() => setMenuOpen(false)} className="rounded-xl px-4 py-3 text-sm text-zinc-300 transition hover:bg-white/5 hover:text-[#fda4af]">{item.label}</a>)}</nav></div></div>
    </header>

    <main id="landing-main">
      <section id="home" className="scroll-mt-20 relative isolate overflow-hidden px-5 pb-20 pt-20 sm:px-8 sm:pb-24 sm:pt-28">
        <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_50%_20%,rgba(190,18,60,0.09),transparent_65%)]" />
        <div className="mx-auto max-w-5xl text-center">
          <motion.p {...reveal(0)} className="mx-auto flex w-fit items-center gap-2 rounded-full border border-[#be123c]/20 bg-[#be123c]/5 px-4 py-2 text-xs text-[#fda4af]"><span className="h-1.5 w-1.5 rounded-full bg-[#be123c]" />{t('landing.eyebrow')}</motion.p>
          <motion.h1 {...reveal(0.08)} className="mx-auto mt-7 max-w-4xl text-[clamp(2.4rem,6vw,5rem)] font-semibold leading-[1.08] tracking-[-0.055em]"><span className="text-[#fda4af]">AnorDesk</span> — {t('landing.researchHeadline')}</motion.h1>
          <motion.p {...reveal(0.16)} className="mx-auto mt-7 max-w-xl text-base leading-7 text-zinc-400 sm:text-lg sm:leading-8">{t('landing.description')}</motion.p>
          <motion.div {...reveal(0.24)} className="mt-9 flex flex-wrap justify-center gap-4"><Link to="/auth" className={cta}>{t('landing.start')}<ArrowRight size={17} /></Link><Link to="/marketplace" className="motion-press inline-flex min-h-11 items-center gap-2 px-4 text-sm text-zinc-300 transition hover:text-white">{t('course.explore')}<ArrowUpRight size={16} /></Link></motion.div>
          <div className="mt-6 flex flex-wrap justify-center gap-x-5 gap-y-2 text-xs text-zinc-500">{[t('landing.private'), t('landing.intentional'), t('landing.devices')].map(label => <span key={label} className="flex items-center gap-1.5"><Check size={12} className="text-[#fda4af]/80" />{label}</span>)}</div>

          <motion.div {...reveal(0)} className="relative mx-auto mt-16 max-w-4xl overflow-hidden rounded-2xl border border-white/10 bg-[#101212] text-left shadow-[0_24px_100px_#0008] sm:rounded-3xl" aria-label={t('landing.preview')}>
            <div className="flex h-12 items-center justify-between border-b border-white/[0.06] px-5"><Logo iconClassName="h-5 w-5" /><span className="text-[10px] text-zinc-500">{t('landing.preview')}</span></div>
            <div className="grid sm:grid-cols-[1.2fr_1fr]">
              <div className="border-b border-white/[0.06] p-6 sm:border-b-0 sm:border-r sm:p-10"><p className="flex items-center gap-2 text-xs text-zinc-500"><NotebookPen size={14} />NorPad</p><h2 className="mt-6 text-2xl font-medium tracking-tight sm:text-3xl">{t('landing.previewTitle')}</h2><p className="mt-4 max-w-sm text-sm leading-7 text-zinc-400">{t('landing.previewBody')}</p><div className="mt-7 space-y-3" aria-hidden>{['w-full', 'w-5/6', 'w-3/5'].map(width => <div key={width} className={`h-1.5 rounded-full bg-white/[0.06] ${width}`} />)}</div><p className="mt-7 flex items-center gap-2 text-xs text-[#fda4af]"><span className="h-1 w-5 rounded-full bg-[#be123c]" />{t('landing.previewGoal')}</p></div>
              <div className="flex flex-col items-center justify-center bg-[radial-gradient(ellipse_at_center,rgba(190,18,60,0.05),transparent_70%)] p-7"><p className="mb-5 flex items-center gap-2 text-xs text-zinc-500"><Timer size={14} />{t('landing.focusTimer')}</p><div className="relative flex h-40 w-40 items-center justify-center rounded-full border-2 border-[#be123c]/80 shadow-[0_0_30px_rgba(190,18,60,0.08)]"><div aria-hidden className="absolute inset-2 rounded-full border border-white/5" /><span className="font-mono text-4xl tracking-tight text-zinc-100">25:00</span></div><p className="mt-5 text-xs text-zinc-500">{t('landing.oneThing')}</p></div>
            </div>
          </motion.div>
        </div>
      </section>

      <section id="features" className="scroll-mt-20 border-t border-white/[0.06] px-5 py-14 sm:px-8 sm:py-24">
        <div className="mx-auto max-w-6xl"><motion.div {...reveal()}><p className="text-xs font-medium uppercase tracking-[0.2em] text-[#fda4af]">{t('landing.features')}</p><h2 className="mt-4 max-w-xl text-2xl font-medium leading-tight tracking-tight sm:text-4xl">{t('landing.featuresTitle')}</h2></motion.div>
          <div className="mt-10 grid gap-4 md:grid-cols-2">
            {[
              { icon: NotebookPen, title: 'NorPad', description: t('landing.notesDescription'), tags: [t('landing.notebooks'), t('landing.formatting'), t('landing.autosave')], upcoming: false },
              { icon: Timer, title: t('landing.focusTimer'), description: t('landing.timerDescription'), tags: ['Pomodoro', t('Daily goal'), t('Study history')], upcoming: false },
              { icon: Users, title: 'Rooms', description: t('landing.roomsDescription'), tags: [t('landing.sharedInterests'), t('landing.collaboration')], upcoming: true },
              { icon: ShoppingBag, title: t('landing.marketplace'), description: t('landing.marketDescription'), tags: [t('landing.buyCourses'), t('landing.sellCourses')], upcoming: true },
            ].map(({ icon: Icon, title, description, tags, upcoming }, index) => <motion.article {...reveal(index * 0.09)} key={title} className="group relative rounded-3xl"><div className={`h-full overflow-hidden rounded-3xl border border-white/10 p-7 backdrop-blur-xl transition-[transform,border-color,box-shadow] duration-300 ease-out group-hover:-translate-y-1 group-hover:border-[#be123c]/40 group-hover:shadow-[0_0_15px_rgba(190,18,60,0.2)] motion-reduce:transform-none motion-reduce:transition-none sm:p-9 ${index === 0 ? 'bg-[linear-gradient(135deg,rgba(190,18,60,0.08),rgba(255,255,255,0.015))]' : 'bg-white/[0.025]'}`}>
              <div className="flex items-center justify-between gap-3"><span className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[#be123c]/15 bg-[#be123c]/5 text-[#fda4af] transition-[background-color,box-shadow] duration-300 group-hover:bg-[#be123c]/10 group-hover:shadow-[0_0_20px_rgba(190,18,60,0.12)]"><Icon size={24} strokeWidth={1.5} /></span><span className={`rounded-full border px-3 py-1 text-[11px] ${upcoming ? 'border-white/10 text-zinc-500' : 'border-[#be123c]/20 text-[#fda4af]'}`}>{upcoming ? t('Coming soon') : t('landing.available')}</span></div>
              <h3 className="mt-7 text-2xl font-medium">{title}</h3><p className="mt-3 max-w-lg text-sm leading-7 text-zinc-400">{description}</p><div className="mt-7 flex flex-wrap gap-2">{tags.map(tag => <span key={tag} className="rounded-full border border-white/10 px-3 py-1.5 text-xs text-zinc-400">{tag}</span>)}</div>
            </div></motion.article>)}
          </div>
        </div>
      </section>

      <section id="rooms" className="scroll-mt-24 border-t border-white/[0.06] px-5 py-14 sm:px-8 sm:py-24">
        <div className="mx-auto grid grid-cols-1 max-w-6xl items-center gap-8 sm:gap-12 lg:grid-cols-2 lg:gap-20"><motion.div {...reveal()}><p className="text-xs font-medium uppercase tracking-[0.2em] text-[#fda4af]">Rooms · {t('Coming soon')}</p><h2 className="mt-4 text-2xl font-medium leading-tight tracking-tight sm:text-4xl">{t('landing.roomsTitle')}</h2><p className="mt-6 text-base leading-8 text-zinc-400">{t('landing.roomsBody')}</p><a href="#ecosystem" className="mt-6 inline-flex min-h-11 items-center gap-2 text-sm text-[#fda4af]">{t('landing.viewEcosystem')}<ArrowRight size={16} /></a></motion.div>
          <motion.div {...reveal(0.12)} className="rounded-2xl border border-[#be123c]/15 bg-[radial-gradient(ellipse_at_top_right,rgba(190,18,60,0.07),transparent_70%)] p-4 sm:p-8"><div className="mb-6 flex items-center justify-between gap-3"><h3 className="text-sm font-medium text-zinc-300">{t('landing.roomTopics')}</h3><Users size={18} className="text-[#fda4af]" /></div>{[t('landing.topicCode'), t('landing.topicLanguages'), t('landing.topicResearch')].map(topic => <div key={topic} className="mt-3 flex items-center gap-3 rounded-xl border border-white/[0.06] bg-[#101212] px-3 py-3 sm:px-4 sm:py-5"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/5 font-mono text-xs text-[#fda4af]"><Users size={18} /></span><span className="min-w-0 flex-1 break-words text-xs sm:text-sm text-zinc-300">{topic}</span><span className="text-[10px] text-zinc-500">{t('Coming soon')}</span></div>)}<p className="mt-5 text-xs leading-6 text-zinc-500">{t('landing.roomsPreview')}</p></motion.div>
        </div>
      </section>

      <section id="ecosystem" className="relative isolate scroll-mt-24 overflow-hidden border-t border-white/[0.06] px-5 py-14 sm:px-8 sm:py-32">
        <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_50%_50%,rgba(190,18,60,0.07),transparent_65%)]" />
        <div className="mx-auto max-w-5xl text-center">
          <motion.div {...reveal()} className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border border-[#be123c]/20 bg-[#be123c]/5 text-[#fda4af] shadow-[0_0_40px_rgba(190,18,60,0.08)]"><Globe2 size={30} strokeWidth={1.25} aria-hidden /></motion.div>
          <motion.h2 {...reveal(0.08)} className="mt-8 text-3xl font-medium tracking-tight sm:text-5xl">{t('landing.ecosystemTitle')}</motion.h2>
          <motion.p {...reveal(0.16)} className="mx-auto mt-7 max-w-3xl text-base leading-8 text-zinc-400 sm:text-lg sm:leading-9">{t('landing.ecosystemBody')}</motion.p>
          <motion.div {...reveal(0.2)} className="relative mx-auto mt-12 grid max-w-xl grid-cols-[1fr_auto_1fr] items-center gap-4 rounded-3xl border border-white/[0.08] bg-white/[0.02] p-5 backdrop-blur-xl sm:gap-8 sm:p-8">
            <span className="flex flex-col items-center gap-3 text-xs text-zinc-300 sm:text-sm"><NotebookPen size={22} className="text-[#fda4af]" />NorPad</span>
            <span className="flex h-16 w-16 items-center justify-center rounded-2xl border border-[#be123c]/20 bg-[#be123c]/5 shadow-[0_0_35px_rgba(190,18,60,0.1)]"><Logo showText={false} iconClassName="h-9 w-9" /></span>
            <span className="flex flex-col items-center gap-3 text-center text-xs text-zinc-300 sm:text-sm"><Timer size={22} className="text-[#fda4af]" />{t('landing.focusTimer')}</span>
          </motion.div>
        </div>
      </section>

      <section id="about" className="scroll-mt-24 border-t border-white/[0.06] px-5 py-14 sm:px-8 sm:py-24"><div className="mx-auto grid max-w-6xl gap-12 md:grid-cols-2 md:gap-20"><motion.div {...reveal()}><p className="text-xs font-medium uppercase tracking-[0.2em] text-[#fda4af]">{t('landing.community')}</p><h2 className="mt-4 text-2xl font-medium leading-tight tracking-tight sm:text-4xl">{t('landing.communityTitle')}</h2></motion.div><motion.div {...reveal(0.12)}><p className="text-base leading-8 text-zinc-300">{t('landing.communityBody')}</p><p className="mt-6 text-sm leading-7 text-zinc-500">{t('landing.communityNote')}</p></motion.div></div></section>

      <section className="border-t border-white/[0.06] bg-[radial-gradient(ellipse_at_50%_100%,rgba(190,18,60,0.08),transparent_70%)] px-5 py-24 text-center"><motion.div {...reveal()}><h2 className="text-3xl font-medium tracking-tight sm:text-4xl">{t('landing.finalTitle')}</h2><p className="mt-4 text-sm leading-7 text-zinc-400">{t('landing.finalBody')}</p><Link to="/auth" className={`${cta} mt-8`}>{t('landing.start')}<ArrowRight size={17} /></Link></motion.div></section>
    </main>

    <footer className="border-t border-white/[0.06] px-5 py-8 sm:px-8"><div className="mx-auto flex max-w-6xl flex-col gap-6 sm:flex-row sm:items-center sm:justify-between"><div className="flex items-center gap-4"><Logo showText={false} iconClassName="h-6 w-6" /><p className="text-xs text-zinc-500">© {new Date().getFullYear()} AnorDesk. {t('landing.rights')}</p></div><div className="flex flex-wrap gap-6 text-xs text-zinc-400"><a href="#ecosystem" className="transition hover:text-white">{t('landing.ecosystemNav')}</a><a href="#features" className="transition hover:text-white">{t('landing.features')}</a><a href="#about" className="transition hover:text-white">{t('landing.about')}</a><Link to="/auth" className="transition hover:text-white">{t('Sign in')}</Link></div></div></footer>
  </div>;
}
