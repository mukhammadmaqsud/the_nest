import { useState } from 'react';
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

export default function ProductPreview({ id = 'preview', showcase = false }: { id?: string; showcase?: boolean }) {
  const [active, select] = useState<PreviewTool>(showcase ? 'timer' : 'notes');
  const { ref, visible } = useDemoVisibility();
  return <div className={`landing-product ${showcase ? 'tool-showcase' : ''}`} ref={ref}>
    <div className="product-picker"><div className="landing-product-tabs" role={showcase ? 'group' : 'tablist'} aria-label={t('welcome.tryTools')}>{previewTools.map(({ id: tool, name }, index) => <button type="button" key={tool} id={`${id}-tab-${tool}`} role={showcase ? undefined : 'tab'} aria-selected={showcase ? undefined : active === tool} aria-pressed={showcase ? active === tool : undefined} aria-controls={`${id}-${tool}`} tabIndex={showcase || active === tool ? 0 : -1} onClick={() => select(tool)} onKeyDown={event => {
      let next = index;
      if (event.key === 'ArrowRight' || (showcase && event.key === 'ArrowDown')) next = (index + 1) % previewTools.length;
      else if (event.key === 'ArrowLeft' || (showcase && event.key === 'ArrowUp')) next = (index + previewTools.length - 1) % previewTools.length;
      else if (event.key === 'Home') next = 0;
      else if (event.key === 'End') next = previewTools.length - 1;
      else return;
      event.preventDefault(); select(previewTools[next].id); document.getElementById(`${id}-tab-${previewTools[next].id}`)?.focus();
    }}>{name}</button>)}</div>
    {showcase && <div className="tool-description" aria-live="polite"><h3>{previewTools.find(tool => tool.id === active)?.name}</h3><p>{t(`landing.tools.${active}`)}</p></div>}</div>
    <div className="landing-preview-window"><div className="demo-workspace">
      {!showcase && <nav className="demo-workspace-nav" aria-label={t('demo.previewNavigation')}>{previewTools.map(({ id: tool, name, icon: Icon }) => <button type="button" key={tool} aria-pressed={active === tool} onClick={() => select(tool)}><Icon size={18} aria-hidden="true" /><span>{name}</span></button>)}<span className="demo-workspace-account"><span aria-hidden="true">M</span>{t('demo.sampleAccount')}</span></nav>}
      <div className="demo-workspace-content">{previewTools.map(({ id: tool }) => <div key={tool} id={`${id}-${tool}`} role={showcase ? 'region' : 'tabpanel'} aria-labelledby={`${id}-tab-${tool}`} aria-hidden={active !== tool} inert={active !== tool} className="demo-workspace-panel" data-active={active === tool}>
        {tool === 'notes' ? <NotesPreview visible={visible && active === 'notes'} /> : tool === 'timer' ? <TimerPreview visible={visible && active === 'timer'} /> : tool === 'ai' ? <AIPreview visible={visible && active === 'ai'} /> : <ChatPreview />}
      </div>)}</div>
    </div></div>
  </div>;
}
