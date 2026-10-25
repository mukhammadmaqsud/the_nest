import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { t } from '@/i18n';

const stages = ['learn', 'capture', 'focus', 'understand', 'continue'] as const;

export default function StudyWorkflow() {
  return <section id="ecosystem" className="landing-container study-workflow" aria-labelledby="workflow-title">
    <div className="workflow-intro"><h2 id="workflow-title">{t('landing.study.workflowTitle')}</h2><p>{t('landing.study.workflowCopy')}</p></div>
    <ol className="study-sequence">{stages.map((stage, index) => <li key={stage}>
      <span className="study-sequence-number" aria-hidden="true">0{index + 1}</span>
      <div><h3>{t(`landing.study.step.${stage}`)}</h3><p>{t(`landing.study.step.${stage}Copy`)}</p></div>
    </li>)}</ol>
    <Link className="landing-text-link workflow-catalogue" to="/marketplace">{t('course.explore')}<ArrowUpRight size={15} aria-hidden="true" /></Link>
  </section>;
}
