import { useState } from 'react';
import Logo from '@/components/ui/Logo';
import { t } from '@/i18n';
import NotesPreview from './NotesPreview';
import TimerPreview from './TimerPreview';
import AIPreview from './AIPreview';
import ChatPreview from './ChatPreview';
import { useDemoVisibility } from './useDemoVisibility';
import { previewTools, type PreviewTool } from './previewTools';
import '@/modules/norpad/norpad.css';
import '@/modules/ruby/ruby.css';
import '@/modules/messenger/messenger.css';
import './preview.css';

export default function ProductPreview({ value, onChange }: { value?: PreviewTool; onChange?: (tool: PreviewTool) => void }) {
  const [local, setLocal] = useState<PreviewTool>('notes');
  const active = value ?? local;
  const select = onChange ?? setLocal;
  const { ref, visible } = useDemoVisibility();
  return <div className="landing-product" ref={ref}>
    <div className="landing-product-tabs" role="tablist" aria-label={t('welcome.tryTools')}>{previewTools.map(({ id, name }, index) => <button type="button" key={id} id={`preview-tab-${id}`} role="tab" aria-selected={active === id} aria-controls={`preview-${id}`} tabIndex={active === id ? 0 : -1} onClick={() => select(id)} onKeyDown={event => {
      let next = index;
      if (event.key === 'ArrowRight') next = (index + 1) % previewTools.length;
      else if (event.key === 'ArrowLeft') next = (index + previewTools.length - 1) % previewTools.length;
      else if (event.key === 'Home') next = 0;
      else if (event.key === 'End') next = previewTools.length - 1;
      else return;
      event.preventDefault(); select(previewTools[next].id); document.getElementById(`preview-tab-${previewTools[next].id}`)?.focus();
    }}>{name}</button>)}</div>
    <div className="landing-preview-window"><div className="landing-preview-top"><Logo iconClassName="h-5 w-5" /><span>{t('demo.tryNow')}</span><span className="landing-demo-label">{t('demo.interactive')}</span></div>
      <div className="demo-workspace"><nav className="demo-workspace-nav" aria-label={t('demo.previewNavigation')}>{previewTools.map(({ id, name, icon: Icon }) => <button type="button" key={id} aria-pressed={active === id} onClick={() => select(id)}><Icon size={18} aria-hidden="true" /><span>{name}</span></button>)}<span className="demo-workspace-account"><span aria-hidden="true">M</span>{t('demo.sampleAccount')}</span></nav>
        <div className="demo-workspace-content">{previewTools.map(({ id }) => <div key={id} id={`preview-${id}`} role="tabpanel" aria-labelledby={`preview-tab-${id}`} aria-hidden={active !== id} inert={active !== id} className="demo-workspace-panel" data-active={active === id}>
          {id === 'notes' ? <NotesPreview visible={visible && active === 'notes'} /> : id === 'timer' ? <TimerPreview visible={visible && active === 'timer'} /> : id === 'ai' ? <AIPreview visible={visible && active === 'ai'} /> : <ChatPreview />}
        </div>)}</div>
      </div>
    </div><p className="landing-preview-help">{t('landing.study.previewHint')}</p>
  </div>;
}
