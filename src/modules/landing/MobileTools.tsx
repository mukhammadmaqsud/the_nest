import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { t } from '@/i18n';
import { Collapse } from './LandingMotion';
import { landingTools, mentorIcon as MentorIcon } from './landingTools';

// Keep each explanation and its preview together on a narrow screen.
export default function MobileTools() {
  const [open, setOpen] = useState<string | null>(null);
  return <div className="landing-mobile-tools">
    {landingTools.map(tool => {
      const Icon = tool.icon;
      const name = tool.id === 'courses' ? t(tool.name) : tool.name;
      const expanded = open === tool.id;
      return <article className="landing-mobile-tool" data-tool={tool.id} key={tool.id}>
        <div className="landing-mobile-tool-summary">
          <Icon className="landing-mobile-tool-icon" size={22} strokeWidth={1.5} aria-hidden="true" />
          <h3><button type="button" id={`mobile-tool-${tool.id}`} aria-expanded={expanded} aria-controls={`mobile-preview-${tool.id}`} aria-describedby={`mobile-copy-${tool.id}`} onClick={() => setOpen(expanded ? null : tool.id)}>{name}<ChevronDown size={18} aria-hidden="true" /></button></h3>
          <p id={`mobile-copy-${tool.id}`}>{t(tool.description)}</p>
        </div>
        <Collapse open={expanded} id={`mobile-preview-${tool.id}`}>
          <figure className="landing-mobile-tool-preview" aria-labelledby={`mobile-tool-${tool.id}`}>
            {expanded && <img src={tool.id === 'ai' ? '/landing/ruddy-plan-mobile.png' : `/landing/${tool.media}-mobile.webp`} alt={t(tool.description)} decoding="async" />}
            <figcaption>{t('landing.mobile.example')}</figcaption>
          </figure>
        </Collapse>
      </article>;
    })}
    <article className="landing-mobile-mentor">
      <MentorIcon size={20} strokeWidth={1.5} aria-hidden="true" />
      <p><strong>{t('landing.new.mentoring')}</strong><span>{t('landing.new.mentoringNote')}</span></p>
    </article>
  </div>;
}
