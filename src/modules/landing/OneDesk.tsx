import Logo from '@/components/ui/Logo';
import { t } from '@/i18n';
import { previewTools, type PreviewTool } from './previewTools';

export default function OneDesk({ active, onSelect }: { active: PreviewTool; onSelect: (tool: PreviewTool) => void }) {
  return <section id="about" className="one-desk" aria-labelledby="one-desk-title"><div className="landing-container one-desk-grid">
    <div className="separate-windows" aria-label={t('landing.study.separateTools')}>{(['notes', 'timer', 'ai', 'chat'] as const).map(tool => <p key={tool}>{t(`landing.study.apart.${tool}`)}</p>)}</div>
    <div className="together-desk"><Logo showText={false} iconClassName="h-10 w-10" /><h2 id="one-desk-title">{t('landing.study.deskTitle')}</h2><p>{t('landing.study.deskCopy')}</p>
      <div className="desk-navigation" role="group" aria-label={t('demo.previewNavigation')}>{previewTools.map(tool => <button type="button" key={tool.id} aria-pressed={active === tool.id} aria-controls={`preview-${tool.id}`} onClick={() => onSelect(tool.id)}>{tool.name}</button>)}</div>
    </div>
  </div></section>;
}
