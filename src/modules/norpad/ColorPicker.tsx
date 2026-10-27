import type { CSSProperties } from 'react';
import { Check, RotateCcw } from 'lucide-react';
import { t } from '@/i18n';
import { notebookColors } from '@/lib/notebookColors';

export default function ColorPicker({ label, value, onChange }: { label: string; value?: string; onChange: (color?: string) => void }) {
  return <fieldset className="norpad-color-field"><legend>{label}</legend>
    <div className="norpad-color-options">{notebookColors.map(option => <button type="button" key={option.value} aria-label={t(`norpad.color.${option.name}`)} title={t(`norpad.color.${option.name}`)} aria-pressed={value === option.value} style={{ '--book-color': option.value } as CSSProperties} onClick={() => onChange(option.value)}><span>{value === option.value && <Check size={16} strokeWidth={2.5} />}</span></button>)}</div>
    <button type="button" className="norpad-color-auto" aria-pressed={value === undefined} onClick={() => onChange(undefined)}><RotateCcw size={15} /><span>{t('norpad.automaticColor')}</span>{value === undefined && <Check size={15} />}</button>
  </fieldset>;
}
