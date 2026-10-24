import { useEffect, useRef, useState } from 'react';
import { motion, useInView, useReducedMotion } from 'framer-motion';
import Logo from '@/components/ui/Logo';
import { t } from '@/i18n';
import NotesPreview from './NotesPreview';
import TimerPreview from './TimerPreview';
import AIPreview from './AIPreview';
import ChatPreview from './ChatPreview';
import '@/modules/norpad/norpad.css';
import '@/modules/ruby/ruby.css';
import '@/modules/messenger/messenger.css';
import './preview.css';
import { previewTools } from './previewTools';


type Preview = typeof previewTools[number]['id'];
export default function ProductPreview() {
  const [active, setActive] = useState<Preview>('notes');
  const [foreground, setForeground] = useState(true);
  const root = useRef<HTMLDivElement>(null);
  const inView = useInView(root, { amount: 0.08 });
  const reduced = useReducedMotion();
  useEffect(() => { const visibility = () => setForeground(document.visibilityState !== 'hidden'); visibility(); document.addEventListener('visibilitychange', visibility); return () => document.removeEventListener('visibilitychange', visibility); }, []);
  const visible = inView && foreground;
  return <div className="landing-product" ref={root}>
    <div className="landing-product-tabs" role="tablist" aria-label={t('welcome.tryTools')}>{previewTools.map(({ id, name, icon: Icon }, index) => <button type="button" key={id} id={`preview-tab-${id}`} role="tab" aria-selected={active === id} aria-controls={`preview-${id}`} tabIndex={active === id ? 0 : -1} onClick={() => setActive(id)} onKeyDown={event => {
      let next = index;
      if (event.key === 'ArrowRight') next = (index + 1) % previewTools.length;
      else if (event.key === 'ArrowLeft') next = (index + previewTools.length - 1) % previewTools.length;
      else if (event.key === 'Home') next = 0;
      else if (event.key === 'End') next = previewTools.length - 1;
      else return;
      event.preventDefault(); setActive(previewTools[next].id); document.getElementById(`preview-tab-${previewTools[next].id}`)?.focus();
    }}>{active === id && <motion.span className="landing-tab-active" layoutId="landing-preview-tab" transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 380, damping: 32 }} />}<Icon size={18} /><span>{name}</span></button>)}</div>
    <div className="landing-preview-window"><div className="landing-preview-top"><Logo iconClassName="h-5 w-5" /><span>{t('demo.tryNow')}</span><span className="landing-demo-label"><i />{t('demo.interactive')}</span></div>
      <div className="demo-workspace"><nav className="demo-workspace-nav" aria-label={t('demo.previewNavigation')}>{previewTools.map(({ id, name, icon: Icon }) => <button type="button" key={id} aria-pressed={active === id} onClick={() => setActive(id)}><Icon size={17} /><span>{name}</span></button>)}<span className="demo-workspace-account"><span>M</span>{t('demo.sampleAccount')}</span></nav>
        <div className="demo-workspace-content">{previewTools.map(({ id }) => <motion.div key={id} id={`preview-${id}`} role="tabpanel" aria-labelledby={`preview-tab-${id}`} aria-hidden={active !== id} inert={active !== id} className="demo-workspace-panel" data-active={active === id} initial={false} animate={{ opacity: active === id ? 1 : 0, y: active === id ? 0 : 12 }} transition={{ duration: reduced ? 0 : 0.32, ease: [0.22, 1, 0.36, 1] }}>
          {id === 'notes' ? <NotesPreview visible={visible && active === 'notes'} /> : id === 'timer' ? <TimerPreview visible={visible && active === 'timer'} /> : id === 'ai' ? <AIPreview visible={visible && active === 'ai'} /> : <ChatPreview />}
        </motion.div>)}</div>
      </div>
    </div><p className="landing-preview-help"><span className="landing-status-dot" />{t('demo.previewHint')}</p>
  </div>;
}
