import { language } from '@/i18n';
import { rubyModes, type RubyMode } from './ruby';

const pools = {
  explain: ['fractions', 'sky', 'electricity', 'inflation', 'memory', 'gravity'],
  summary: ['history', 'article', 'lecture', 'biology', 'literature', 'geography'],
  plan: ['exam', 'reading', 'maths', 'presentation', 'revision', 'habit'],
  practice: ['percentages', 'logic', 'chemistry', 'spelling', 'statistics', 'critical'],
} as const;
export type IdeaId = typeof pools[RubyMode][number];
export type IdeaSet = Record<RubyMode, IdeaId>;
type Recent = Partial<Record<RubyMode, string[]>>;

export function pickIdeas(recent: Recent = {}, random = Math.random) {
  const ideas = {} as IdeaSet;
  const next: Recent = {};
  for (const mode of rubyModes) {
    const pool = pools[mode] as readonly IdeaId[];
    const used = Array.isArray(recent[mode]) ? recent[mode]!.filter(id => pool.includes(id as IdeaId)).slice(-(pool.length - 1)) : [];
    const available = pool.filter(id => !used.includes(id));
    const choice = available[Math.floor(random() * available.length)];
    ideas[mode] = choice;
    next[mode] = [...used, choice].slice(-(pool.length - 1));
  }
  return { ideas, recent: next };
}

export function nextIdeas(account: string) {
  const key = `anordesk-ruby-ideas-${account}-${language}`;
  let recent: Recent = {};
  try {
    const raw = JSON.parse(sessionStorage.getItem(key) ?? '{}');
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) recent = raw;
  } catch { /* Suggestions work when session storage is unavailable. */ }
  const result = pickIdeas(recent);
  try { sessionStorage.setItem(key, JSON.stringify(result.recent)); } catch { /* Only public suggestion IDs are stored. */ }
  return result.ideas;
}
