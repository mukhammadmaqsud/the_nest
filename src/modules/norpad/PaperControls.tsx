import { Check, Paintbrush } from 'lucide-react';
import { t } from '@/i18n';
import EditorPopover from './EditorPopover';
import { paperPatterns, paperTones, type PaperAppearance } from './appearance';

export default function PaperControls({ value, onChange }: { value: PaperAppearance; onChange: (value: PaperAppearance) => void }) {
  return <EditorPopover label={t('norpad.paperAppearance')} icon={<Paintbrush size={18} />} stayOpen>
      <h2 className="norpad-popover-title">{t('norpad.paperPattern')}</h2>
      <div className="norpad-paper-choices">{paperPatterns.map(pattern => <button type="button" key={pattern} aria-pressed={value.pattern === pattern} onClick={() => onChange({ ...value, pattern })}>
        <span className="norpad-paper-sample" data-pattern={pattern}>{value.pattern === pattern && <Check size={16} />}</span><span>{t(`norpad.paper.${pattern}`)}</span>
      </button>)}</div>
      <h2 className="norpad-popover-title">{t('norpad.paperTone')}</h2>
      <div className="norpad-paper-choices">{paperTones.map(tone => <button type="button" key={tone} aria-pressed={value.tone === tone} onClick={() => onChange({ ...value, tone })}>
        <span className="norpad-tone-sample" data-tone={tone}>{value.tone === tone && <Check size={16} />}</span><span>{t(`norpad.tone.${tone}`)}</span>
      </button>)}</div>
  </EditorPopover>;
}
