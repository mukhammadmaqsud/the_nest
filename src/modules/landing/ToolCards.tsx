import { t } from '@/i18n';
import { Reveal } from './LandingMotion';
import { landingTools, mentorIcon as MentorIcon } from './landingTools';

export default function ToolCards({ onSelect }: { onSelect: (index: number) => void }) {
  return <div className="landing-feature-grid">
    {landingTools.map((item, index) => {
      const Icon = item.icon;
      const name = item.id === 'courses' ? t(item.name) : item.name;
      return <Reveal key={item.id} delay={index * 55}>
        <article className="landing-feature" data-tool={item.id} data-interactive>
          <div className="landing-feature-top" aria-hidden="true">
            <span className="landing-feature-icon"><Icon size={26} strokeWidth={1.5} /></span>
          </div>
          <h3><button type="button" className="landing-feature-button" aria-label={t('landing.new.previewTool', { tool: name })} aria-describedby={`feature-${item.id}-copy`} aria-controls="tool-preview" onClick={() => onSelect(index)}>{name}</button></h3>
          <p id={`feature-${item.id}-copy`}>{t(item.description)}</p>
        </article>
      </Reveal>;
    })}
    <Reveal delay={275}>
      <article className="landing-feature" data-tool="mentoring">
        <div className="landing-feature-top" aria-hidden="true"><span className="landing-feature-icon"><MentorIcon size={26} strokeWidth={1.5} /></span></div>
        <h3>{t('landing.new.mentoring')}</h3>
        <p>{t('landing.new.mentoringCopy')}</p>
        <small>{t('landing.new.mentoringNote')}</small>
      </article>
    </Reveal>
  </div>;
}
