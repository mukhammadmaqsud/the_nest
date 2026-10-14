import { Check, Heart, Zap } from 'lucide-react';
import type { CSSProperties } from 'react';
import { t } from '@/i18n';
import { ACCENT_PRESETS, WORKSPACE_THEME_KEYS, useThemeStore } from '@/store/useThemeStore';

export default function ThemeSettings() {
  const { accentKey, setAccent } = useThemeStore();
  return <section className="rounded-2xl border border-white/10 bg-white/[0.025] p-5 sm:p-6">
    <h2 className="text-lg font-medium text-zinc-100">{t('Appearance')}</h2>
    <p className="mt-1 text-sm leading-6 text-zinc-400">{t('Choose a color that feels like you.')}</p>
    <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
      {WORKSPACE_THEME_KEYS.map(key => ACCENT_PRESETS[key]).map(theme => <button key={theme.key} type="button" onClick={() => setAccent(theme.key)} aria-pressed={accentKey === theme.key}
        style={{ '--preview': theme.hex, '--preview-secondary': theme.secondary, '--preview-tertiary': theme.tertiary ?? theme.secondary, '--preview-muted': theme.muted, '--preview-border': theme.border } as CSSProperties}
        className={`motion-press relative overflow-hidden rounded-xl border bg-[#111115] p-3 text-left transition-all duration-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-soft motion-reduce:transition-none ${accentKey === theme.key ? 'border-[var(--preview)] shadow-[0_0_20px_var(--preview-muted)]' : 'border-white/10 hover:border-[var(--preview-border)]'}`}>
        <span aria-hidden className="mb-3 flex h-16 items-center gap-2 rounded-lg bg-[linear-gradient(120deg,var(--preview-muted),color-mix(in_srgb,var(--preview-tertiary)_22%,transparent),color-mix(in_srgb,var(--preview-secondary)_18%,transparent))] px-3 shadow-[inset_0_0_16px_var(--preview-muted)]">
          <span className="h-8 w-1 rounded-full bg-[var(--preview)]" /><span className="flex-1 space-y-2"><span className="block h-1.5 w-2/3 rounded bg-[var(--preview)] opacity-80" /><span className="block h-1.5 w-1/2 rounded bg-[var(--preview-secondary)] opacity-60" /></span>
          {theme.key === 'rose' && <Heart size={18} className="text-[var(--preview)] opacity-70" fill="currentColor" />}
          {theme.key === 'cyberpunk' && <Zap size={18} className="text-[var(--preview)]" />}
          {accentKey === theme.key && <Check size={16} className="text-[var(--preview)]" />}
        </span>
        <span className="block text-xs font-medium text-zinc-200">{theme.label}</span>
      </button>)}
    </div>
    <button type="button" onClick={() => setAccent('pomegranate')} aria-pressed={accentKey === 'pomegranate'} className="mt-4 min-h-11 rounded-lg px-3 py-2 text-xs text-accent-soft transition hover:bg-accent-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-soft">{t('Reset to AnorDesk colors')}</button>
    <p className="mt-4 text-xs text-zinc-500">{t('Your theme is remembered on this device.')}</p>
  </section>;
}
