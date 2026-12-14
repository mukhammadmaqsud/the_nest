import { t } from '@/i18n';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

// ─── Accent Palette ────────────────────────────────────────────────────────

export type AccentKey = 'pomegranate' | 'violet' | 'blue' | 'white' | 'rose' | 'cyberpunk' | 'lawngreen' | 'new-year';

export interface AccentConfig {
  key: AccentKey;
  label: string;
  hex: string;
  secondary: string; // complementary color for ambient backgrounds, never body text
  tertiary?: string;
  canvas?: string;
  highlight?: string;
  dim: string;
  muted: string;
  glow: string;
  border: string;
  text: string; // readable variant for dark backgrounds
  foreground: string; // readable text and icons on solid accent backgrounds
}

export const WORKSPACE_THEME_KEYS = ['pomegranate', 'blue', 'violet', 'lawngreen', 'rose', 'cyberpunk', 'white', 'new-year'] as const satisfies readonly AccentKey[];

export const ACCENT_PRESETS: Record<AccentKey, AccentConfig> = {
  pomegranate: {
    key: 'pomegranate', label: t('Pomegranate'),
    hex: '#be123c', secondary: '#fb7185', dim: '#881337',
    muted: 'rgba(190, 18, 60, 0.12)', glow: 'rgba(190, 18, 60, 0.28)',
    border: 'rgba(190, 18, 60, 0.4)', text: '#fda4af', foreground: '#ffffff',
  },
  blue: {
    key: 'blue',
    label: t("Electric Blue"),
    hex: '#3b82f6',
    secondary: '#a78bfa',
    dim: '#1d4ed8',
    muted: 'rgba(59, 130, 246, 0.15)',
    glow: 'rgba(59, 130, 246, 0.35)',
    border: 'rgba(59, 130, 246, 0.4)',
    text: '#93c5fd', // blue-300
    foreground: '#09090b',
  },
  violet: {
    key: 'violet',
    label: t("Deep Violet"),
    hex: '#7c3aed',
    secondary: '#f0abfc',
    dim: '#5b21b6',
    muted: 'rgba(124, 58, 237, 0.15)',
    glow: 'rgba(124, 58, 237, 0.35)',
    border: 'rgba(124, 58, 237, 0.4)',
    text: '#c4b5fd', // violet-300
    foreground: '#ffffff',
  },
  lawngreen: {
    key: 'lawngreen', label: t('Lawn Green'), hex: '#7cfc00', secondary: '#bef264', dim: '#4d7c0f',
    muted: 'rgba(124, 252, 0, 0.10)', glow: 'rgba(124, 252, 0, 0.28)',
    border: 'rgba(124, 252, 0, 0.32)', text: '#d9f99d', foreground: '#09090b',
  },
  rose: {
    key: 'rose', label: t('Rose Pink'), hex: '#f05b9b', secondary: '#d94fa5', tertiary: '#95396c', canvas: '#100810', dim: '#a42c63',
    muted: 'rgba(240, 91, 155, 0.12)', glow: 'rgba(240, 91, 155, 0.28)',
    border: 'rgba(240, 91, 155, 0.35)', text: '#f9a9cc', foreground: '#09090b',
  },
  cyberpunk: {
    key: 'cyberpunk', label: t('Cyberpunk'), hex: '#facc15', secondary: '#22d3ee', tertiary: '#e879f9', highlight: '#22d3ee', canvas: '#080b16', dim: '#a16207',
    muted: 'rgba(250, 204, 21, 0.13)', glow: 'rgba(250, 204, 21, 0.35)',
    border: 'rgba(250, 204, 21, 0.45)', text: '#fef08a', foreground: '#09090b',
  },
  white: {
    key: 'white',
    label: t("Arctic White"),
    hex: '#f4f4f5',
    secondary: '#cbd5e1',
    dim: '#a1a1aa',
    muted: 'rgba(244, 244, 245, 0.08)',
    glow: 'rgba(244, 244, 245, 0.20)',
    border: 'rgba(244, 244, 245, 0.25)',
    text: '#e4e4e7', // zinc-200
    foreground: '#09090b',
  },
  'new-year': {
    key: 'new-year', label: t('New Year'), hex: '#e9b872', secondary: '#f0cf9a', tertiary: '#f0cf9a', canvas: '#070d12', dim: '#a16207',
    muted: 'rgba(233, 184, 114, 0.12)', glow: 'rgba(233, 184, 114, 0.28)',
    border: 'rgba(233, 184, 114, 0.38)', text: '#e9b872', foreground: '#070d12',
  },
};

// ─── Apply accent to DOM ────────────────────────────────────────────────────

export type ColorMode = 'dark';
const COLOR_MODE: ColorMode = 'dark';

export function applyModeToDom(mode: ColorMode = COLOR_MODE): void {
  document.documentElement.dataset.mode = mode;
}

function applyAccentToDom(config: AccentConfig): void {
  const root = document.documentElement;
  root.style.setProperty('--accent', config.hex);
  root.style.setProperty('--accent-secondary', config.secondary);
  const tertiary = config.tertiary ?? config.secondary;
  const neon = config.key === 'cyberpunk' || config.key === 'rose';
  root.dataset.theme = config.key;
  root.style.setProperty('--accent-tertiary', tertiary);
  root.style.setProperty('--accent-highlight-muted', config.highlight ? `color-mix(in srgb, ${config.highlight} 4%, transparent)` : 'transparent');
  root.style.setProperty('--theme-canvas', config.canvas ?? '#0a0a0a');
  root.style.setProperty('--theme-ambient-opacity', config.key === 'cyberpunk' ? '0.75' : config.key === 'rose' ? '0.5' : '0.3');
  root.style.setProperty('--theme-chrome', neon
    ? `linear-gradient(115deg, color-mix(in srgb, ${config.hex} 8%, transparent), color-mix(in srgb, ${tertiary} 6%, transparent), color-mix(in srgb, ${config.secondary} 8%, transparent))`
    : `linear-gradient(115deg, ${config.muted}, color-mix(in srgb, ${config.secondary} 5%, transparent))`);
  root.style.setProperty('--accent-secondary-muted', `color-mix(in srgb, ${config.secondary} 10%, transparent)`);
  root.style.setProperty('--accent-gradient', `linear-gradient(120deg, ${config.muted}, color-mix(in srgb, ${tertiary} ${neon ? 22 : 12}%, #111115), color-mix(in srgb, ${config.secondary} ${neon ? 18 : 12}%, #111115))`);
  root.style.setProperty('--accent-rgb', config.hex.slice(1).match(/.{2}/g)!.map(channel => parseInt(channel, 16)).join(' '));
  root.style.setProperty('--accent-foreground', config.foreground);
  root.style.setProperty('--accent-hex',    config.hex);
  root.style.setProperty('--accent-dim',    config.dim);
  root.style.setProperty('--accent-muted',  config.muted);
  root.style.setProperty('--accent-glow',   config.glow);
  root.style.setProperty('--accent-border', config.border);
  root.style.setProperty('--accent-text',   config.text);
}

// ─── Store ─────────────────────────────────────────────────────────────────

interface ThemeState {
  accentKey: AccentKey;
  accent: AccentConfig;
  setAccent: (key: AccentKey) => void;
}

export const useThemeStore = create<ThemeState>()(
  persist(
    (set) => ({
      accentKey: 'pomegranate',
      accent: ACCENT_PRESETS.pomegranate,

      setAccent: (key: AccentKey) => {
        if (!Object.hasOwn(ACCENT_PRESETS, key)) return;
        const config = ACCENT_PRESETS[key];
        applyAccentToDom(config);
        set({ accentKey: key, accent: config });
      },
    }),
    {
      name: 'anordesk-theme',
      partialize: state => ({ accentKey: state.accentKey }),
      merge: (persisted, current) => {
        const previousKey = (persisted as { accentKey?: string } | undefined)?.accentKey;
        const key = (previousKey === 'amber' ? 'cyberpunk' : previousKey === 'teal' ? 'lawngreen' : previousKey) as AccentKey | undefined;
        const accentKey = key && Object.hasOwn(ACCENT_PRESETS, key) ? key : 'pomegranate';
        return { ...current, accentKey, accent: ACCENT_PRESETS[accentKey] };
      },
      onRehydrateStorage: () => (state) => {
        // Re-apply CSS variables after hydration from localStorage
        if (state) {
          applyAccentToDom(state.accent);
        }
      },
    }
  )
);

// ─── Boot: apply default accent immediately ─────────────────────────────────
// Called once from main.tsx before React renders
export function initTheme(): void {
  applyModeToDom();
  applyAccentToDom(useThemeStore.getState().accent);
}
