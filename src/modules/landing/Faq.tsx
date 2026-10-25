import { useId, useState } from 'react';
import { Plus } from 'lucide-react';
import { t } from '@/i18n';
import { Collapse } from './LandingMotion';

export default function Faq() {
  const id = useId();
  const [open, setOpen] = useState<number | null>(null);
  return <div className="landing-faq-list">{([1, 2, 3, 4, 5, 6] as const).map(index => <div className="landing-faq-item" data-open={open === index} key={index}>
    <h3><button type="button" id={`${id}-question-${index}`} aria-expanded={open === index} aria-controls={`${id}-answer-${index}`} onClick={() => setOpen(current => current === index ? null : index)} onKeyDown={event => {
      const keys = ['ArrowDown', 'ArrowUp', 'Home', 'End']; if (!keys.includes(event.key)) return;
      event.preventDefault(); const target = event.key === 'Home' ? 1 : event.key === 'End' ? 6 : event.key === 'ArrowDown' ? index % 6 + 1 : (index + 4) % 6 + 1;
      document.getElementById(`${id}-question-${target}`)?.focus();
    }}>{t(`landing.study.faq${index}Question`)}<Plus size={18} aria-hidden="true" /></button></h3>
    <Collapse id={`${id}-answer-${index}`} open={open === index}><div role="region" aria-labelledby={`${id}-question-${index}`}><p>{t(`landing.study.faq${index}Answer`)}</p></div></Collapse>
  </div>)}</div>;
}
