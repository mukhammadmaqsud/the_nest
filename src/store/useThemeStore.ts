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
  },
};

// ─── Apply accent to DOM ────────────────────────────────────────────────────

function applyAccentToDom(config: AccentConfig): void {
  const root = document.documentElement;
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
        const config = ACCENT_PRESETS[key];
        applyAccentToDom(config);
        set({ accentKey: key, accent: config });
      },
    }),
    {
      name: 'nest-theme',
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
  const stored = localStorage.getItem('nest-theme');
  if (stored) {
    try {
      const parsed = JSON.parse(stored) as { state?: { accentKey?: AccentKey } };
      const key = parsed?.state?.accentKey ?? 'violet';
      applyAccentToDom(ACCENT_PRESETS[key] ?? ACCENT_PRESETS.violet);
      return;
    } catch {
      /* fall through to default */
    }
  }
  applyAccentToDom(ACCENT_PRESETS.violet);
}
