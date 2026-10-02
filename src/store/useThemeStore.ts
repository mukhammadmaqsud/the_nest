import { t } from '@/i18n';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

// ─── Accent Palette ────────────────────────────────────────────────────────

export type AccentKey = 'violet' | 'blue' | 'lawngreen' | 'white';

export interface AccentConfig {
  key: AccentKey;
  label: string;
  hex: string;
  dim: string;
  muted: string;
  glow: string;
  border: string;
  text: string; // readable variant for dark backgrounds
  foreground: string; // readable text and icons on solid accent backgrounds
}

export const ACCENT_PRESETS: Record<AccentKey, AccentConfig> = {
  violet: {
    key: 'violet',
    label: t("Deep Violet"),
    hex: '#7c3aed',
    dim: '#5b21b6',
    muted: 'rgba(124, 58, 237, 0.15)',
    glow: 'rgba(124, 58, 237, 0.35)',
    border: 'rgba(124, 58, 237, 0.4)',
    text: '#c4b5fd', // violet-300
    foreground: '#ffffff',
  },
  blue: {
    key: 'blue',
    label: t("Electric Blue"),
    hex: '#3b82f6',
    dim: '#1d4ed8',
    muted: 'rgba(59, 130, 246, 0.15)',
    glow: 'rgba(59, 130, 246, 0.35)',
    border: 'rgba(59, 130, 246, 0.4)',
    text: '#93c5fd', // blue-300
    foreground: '#09090b',
  },
  lawngreen: {
    key: 'lawngreen',
    label: t("Lime Green"),
    hex: '#84cc16',
    dim: '#4d7c0f',
    muted: 'rgba(132, 204, 22, 0.12)',
    glow: 'rgba(132, 204, 22, 0.30)',
    border: 'rgba(132, 204, 22, 0.35)',
    text: '#bef264', // lime-300
    foreground: '#09090b',
  },
  white: {
    key: 'white',
    label: t("Arctic White"),
    hex: '#f4f4f5',
    dim: '#a1a1aa',
    muted: 'rgba(244, 244, 245, 0.08)',
    glow: 'rgba(244, 244, 245, 0.20)',
    border: 'rgba(244, 244, 245, 0.25)',
    text: '#e4e4e7', // zinc-200
    foreground: '#09090b',
  },
};

// ─── Apply accent to DOM ────────────────────────────────────────────────────

function applyAccentToDom(config: AccentConfig): void {
  const root = document.documentElement;
  root.style.setProperty('--accent', config.hex);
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
      accentKey: 'violet',
      accent: ACCENT_PRESETS.violet,

      setAccent: (key: AccentKey) => {
        if (!Object.hasOwn(ACCENT_PRESETS, key)) return;
        const config = ACCENT_PRESETS[key];
        applyAccentToDom(config);
        set({ accentKey: key, accent: config });
      },
    }),
    {
      name: 'nest-theme',
      partialize: state => ({ accentKey: state.accentKey }),
      merge: (persisted, current) => {
        const key = (persisted as { accentKey?: AccentKey } | undefined)?.accentKey;
        const accentKey = key && Object.hasOwn(ACCENT_PRESETS, key) ? key : 'violet';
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
  applyAccentToDom(useThemeStore.getState().accent);
}
