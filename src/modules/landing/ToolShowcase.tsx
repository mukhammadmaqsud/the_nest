import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Pause, Play } from 'lucide-react';
import { t } from '@/i18n';
import { Reveal } from './LandingMotion';
import { landingTools } from './landingTools';
import ToolCards from './ToolCards';

const positions = [{ left: '0%', top: '18%' }, { left: '86%', top: '12%' }, { left: '0%', top: '65%' }, { left: '86%', top: '62%' }, { left: '44%', top: '85%' }];

export default function ToolShowcase({ motion }: { motion: boolean }) {
  const root = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const [manual, setManual] = useState(false);
  const [visible, setVisible] = useState(false);
  const [pageVisible, setPageVisible] = useState(true);
  const [wide, setWide] = useState(false);
  const playing = motion && visible && pageVisible && !paused;
  useEffect(() => {
    const query = matchMedia('(min-width: 768px)');
    const update = () => setWide(query.matches);
    update(); query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  const tool = landingTools[active];
  const Icon = tool.icon;
  useEffect(() => {
    const element = root.current;
    if (!element || !('IntersectionObserver' in window)) return;
    const observer = new IntersectionObserver(entries => setVisible(entries[0].isIntersecting), { threshold: 0.15 });
    observer.observe(element);
    const visibility = () => setPageVisible(!document.hidden);
    document.addEventListener('visibilitychange', visibility);
    return () => { observer.disconnect(); document.removeEventListener('visibilitychange', visibility); };
  }, []);
  useEffect(() => {
    if (!playing || manual || !wide) return;
    const timer = window.setInterval(() => setActive(value => (value + 1) % landingTools.length), 6500);
    return () => clearInterval(timer);
  }, [playing, active, manual, wide]);
  useEffect(() => {
    const element = video.current;
    if (playing && wide) void element?.play().catch(() => { /* Poster remains visible when autoplay is unavailable. */ });
    else element?.pause();
  }, [playing, active, wide]);
  const choose = (index: number) => { setActive(index); setManual(true); setPaused(false); };
  const showTool = (index: number) => {
    choose(index);
    root.current?.scrollIntoView({ behavior: motion && wide ? 'smooth' : 'instant', block: 'start' });
    document.getElementById('tool-preview')?.focus({ preventScroll: true });
  };
  return <section id="features" className="landing-container landing-tools" aria-labelledby="tools-title">
    <Reveal className="landing-section-heading"><p className="landing-eyebrow">{t('landing.new.why')}</p><h2 id="tools-title">{t('landing.new.whyTitle')}</h2><p>{t('landing.new.whyCopy')}</p></Reveal>
    <div className="landing-orbit" data-playing={playing} ref={root}>
      <div className="landing-mobile-tool-picker"><select id="mobile-tool-select" aria-label={t('landing.new.toolsLabel')} aria-controls="tool-preview" value={active} onChange={event => choose(Number(event.target.value))}>{landingTools.map((item, index) => <option key={item.id} value={index}>{item.id === 'courses' ? t(item.name) : item.name}</option>)}</select></div>
      <div className="landing-laptop">
        <img src="/landing/laptop.webp" alt="" width={1536} height={1024} loading="lazy" decoding="async" />
        <div className="landing-laptop-screen" id="tool-preview" data-tool={tool.id} role={wide ? 'tabpanel' : 'region'} aria-labelledby={wide ? `tool-${tool.id}` : 'tool-mobile-name'} tabIndex={0} onFocus={() => setManual(true)}>
          <img key={`mobile-${tool.media}`} className="landing-mobile-preview" src={`/landing/${tool.media}-mobile.webp`} alt={t(tool.description)} width={390} height={780} loading="lazy" decoding="async" />
          <video key={`video-${tool.media}`} ref={video} muted playsInline loop preload="none" poster={`/landing/${tool.media}.webp`} aria-label={t(tool.description)}>
            {visible && motion && wide && <source src={`/landing/${tool.media}.webm`} type="video/webm" />}
          </video>
        </div>
      </div>
      <div className="landing-orbit-tools" role="tablist" aria-label={t('landing.new.toolsLabel')} onFocus={() => setManual(true)} onKeyDown={event => {
        if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(event.key)) return;
        event.preventDefault();
        const next = event.key === 'Home' ? 0 : event.key === 'End' ? landingTools.length - 1 : (active + (event.key === 'ArrowRight' ? 1 : landingTools.length - 1)) % landingTools.length;
        choose(next); document.getElementById(`tool-${landingTools[next].id}`)?.focus();
      }}>{landingTools.map((item, index) => { const ItemIcon = item.icon; return <button type="button" id={`tool-${item.id}`} className={`landing-orbit-tool orbit-${item.id}`} role="tab" aria-selected={active === index} aria-controls="tool-preview" tabIndex={active === index ? 0 : -1} key={item.id} onClick={() => choose(index)}><ItemIcon size={25} strokeWidth={1.6} aria-hidden="true" /><span>{item.id === 'courses' ? t(item.name) : item.name}</span></button>; })}</div>
      {playing && <span key={active} className="landing-travel-icon" style={positions[active] as CSSProperties} aria-hidden="true"><Icon size={27} /></span>}
    </div>
    <div className="landing-preview-caption"><p><strong id="tool-mobile-name">{tool.id === 'courses' ? t(tool.name) : tool.name}</strong><span>{t(tool.description)}</span></p><button type="button" className="landing-preview-toggle" disabled={!motion} aria-pressed={paused} onClick={() => setPaused(value => !value)} aria-label={t(paused ? 'landing.new.playPreview' : 'landing.new.pausePreview')}>{paused || !motion ? <Play size={15} /> : <Pause size={15} />}</button></div>
    <ToolCards onSelect={showTool} />
  </section>;
}
