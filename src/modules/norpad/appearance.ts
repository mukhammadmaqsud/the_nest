import { useState } from 'react';

export const paperPatterns = ['plain', 'lined', 'grid', 'dots'] as const;
export const paperTones = ['theme', 'warm', 'ocean', 'plum'] as const;
export type PaperPattern = typeof paperPatterns[number];
export type PaperTone = typeof paperTones[number];
export interface PaperAppearance { pattern: PaperPattern; tone: PaperTone }
export function parsePaperAppearance(raw: string | null): PaperAppearance {
  try {
    const value = raw ? JSON.parse(raw) : {};
    return { pattern: paperPatterns.includes(value?.pattern) ? value.pattern : 'plain', tone: paperTones.includes(value?.tone) ? value.tone : 'theme' };
  } catch { return { pattern: 'plain', tone: 'theme' }; }
}
function read(account: string) {
  try { return parsePaperAppearance(localStorage.getItem(`anordesk-norpad-appearance-${account}`)); }
  catch { return parsePaperAppearance(null); }
}
export function usePaperAppearance(account: string) {
  const [state, setState] = useState(() => ({ account, value: read(account) }));
  const value = state.account === account ? state.value : read(account);
  const update = (next: PaperAppearance) => {
    setState({ account, value: next });
    try { localStorage.setItem(`anordesk-norpad-appearance-${account}`, JSON.stringify(next)); } catch { /* Appearance remains usable without storage. */ }
  };
  return [value, update] as const;
}

const coverColors = ['#fb7185', '#60a5fa', '#a78bfa', '#4ade80', '#fbbf24', '#22d3ee'];
export function notebookColor(id: string) {
  let hash = 0;
  for (const char of id) hash = ((hash << 5) - hash + char.charCodeAt(0)) | 0;
  return coverColors[Math.abs(hash) % coverColors.length];
}
