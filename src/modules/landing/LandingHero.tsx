import { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowRight, Pause, Play } from 'lucide-react';
import { Link } from 'react-router-dom';
import { t } from '@/i18n';

const words = ['landing.new.easy', 'landing.new.organized', 'landing.new.interesting', 'landing.new.modern'] as const;

export default function LandingHero({ accountHome, motion, onToggleMotion }: { accountHome?: string; motion: boolean; onToggleMotion: () => void }) {
  const [word, setWord] = useState(0);
  const preview = useRef<HTMLElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [visible, setVisible] = useState(false);
  const [foreground, setForeground] = useState(true);
  const [variant, setVariant] = useState<'desktop' | 'mobile'>('desktop');
  const [activated, setActivated] = useState(false);
  const [ready, setReady] = useState<string | null>(null);
  const playing = motion && variant === 'desktop' && visible && foreground;
  const visibleWord = variant === 'mobile' ? 0 : word;
  useEffect(() => {
    const query = matchMedia('(max-width: 767px)');
    const resize = () => setVariant(query.matches ? 'mobile' : 'desktop');
    const visibility = () => setForeground(!document.hidden);
    resize(); visibility();
    query.addEventListener('change', resize);
    document.addEventListener('visibilitychange', visibility);
    const observer = new IntersectionObserver(entries => {
      const inView = entries[0].isIntersecting;
      setVisible(inView);
      if (inView && motion && !query.matches) setActivated(true);
    }, { threshold: 0.1 });
    if (preview.current) observer.observe(preview.current);
    return () => { observer.disconnect(); query.removeEventListener('change', resize); document.removeEventListener('visibilitychange', visibility); };
  }, [motion, variant]);
  useEffect(() => {
    const element = video.current;
    if (playing) void element?.play().catch(() => { /* Keep the image if the browser declines autoplay. */ });
    else element?.pause();
  }, [playing, activated, variant]);
  useEffect(() => {
    if (!motion || variant === 'mobile') return;
    const timer = window.setInterval(() => { if (!document.hidden) setWord(value => (value + 1) % words.length); }, 3200);
    return () => clearInterval(timer);
  }, [motion, variant]);
  return <section id="home" className="landing-container landing-hero" aria-labelledby="landing-title">
    <div className="landing-hero-copy">
      <h1 id="landing-title"><span className="landing-hero-intro">{t('landing.new.heroTitle')}</span><span className="landing-hero-second">{t('landing.new.heroLead')} <span className="landing-word" aria-hidden="true"><span key={visibleWord}>{t(words[visibleWord])}.</span></span><span className="sr-only">{t(words[0])}.</span></span></h1>
      <p className="landing-hero-description"><span className="landing-desktop-copy">{t('landing.new.heroCopy')}</span><span className="landing-mobile-copy">{t('landing.mobile.heroCopy')}</span></p>
      <div className="landing-hero-actions">
        <Link to={accountHome ?? '/auth?mode=register'} className="app-button app-button-primary">{t(accountHome ? 'landing.study.continueAction' : 'landing.new.freeStart')}<ArrowRight size={17} aria-hidden="true" /></Link>
        <a href="#workspace" className="landing-text-link">{t('welcome.how')}<ArrowDown size={17} aria-hidden="true" /></a>
      </div>
    </div>
    <figure className="landing-product-image" ref={preview}>
      <div className="landing-hero-media" data-video-ready={ready === variant}>
        <picture aria-hidden={variant === 'desktop' && ready === variant || undefined}><source media="(max-width:767px)" srcSet="/landing/home-mobile.webp" width={390} height={700} /><img src="/landing/home.webp" alt={t('landing.workspace.alt')} width={1440} height={820} fetchPriority="high" decoding="async" /></picture>
        {activated && variant === 'desktop' && <video key={variant} ref={video} muted playsInline loop preload="none" onLoadedData={() => setReady(variant)} onError={() => setReady(null)} aria-label={t('landing.new.tourDescription')} aria-hidden={ready !== variant}>
          <source src={`/landing/tour-${variant}.mp4`} type="video/mp4" />
          <source src={`/landing/tour-${variant}.webm`} type="video/webm" />
        </video>}
      </div>
      <figcaption><span className="landing-desktop-tour-caption">{t('landing.new.tourCaption')}</span><span className="landing-mobile-tour-caption">{t('landing.new.mobilePreviewCaption')}</span><button type="button" onClick={onToggleMotion} aria-pressed={!motion} aria-label={t(motion ? 'landing.new.pauseMotion' : 'landing.new.playMotion')}>{motion ? <Pause size={13} /> : <Play size={13} />}<span>{t('landing.new.animation')}</span></button></figcaption>
    </figure>
  </section>;
}
