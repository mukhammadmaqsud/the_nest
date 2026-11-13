export const legacyPadRoute = '/nestpad';

// One-time compatibility import. Original keys stay available until the new copy
// is safely written; existing drafts always win over an older source.
const prefixes = [
  ['nest-pad', 'anordesk-pad'], ['nest-timer', 'anordesk-timer'],
  ['nest-theme', 'anordesk-theme'], ['nest-language', 'anordesk-language'],
  ['nest-outbox', 'anordesk-outbox'],
] as const;
export function migrateWorkspaceData(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(migrateWorkspaceData);
  if (value && typeof value === 'object') {
    const result = Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, migrateWorkspaceData(entry)]));
    if ('nestpad' in result) {
      if (!('norpad' in result)) result.norpad = result.nestpad;
      delete result.nestpad;
    }
    for (const key of ['id', 'notebookId', 'activeNotebookId']) if (result[key] === 'nest-guide-v1') result[key] = 'norpad-guide-v1';
    return result;
  }
  return value;
}
export function migrateBrowserStorage() {
  try { migrateAvailableBrowserStorage(); }
  catch { /* Storage can be entirely unavailable in restricted browser windows. */ }
}
function migrateAvailableBrowserStorage() {
  if (typeof localStorage === 'undefined' || typeof localStorage.key !== 'function') return;
  const keys = Array.from({ length: localStorage.length }, (_, index) => localStorage.key(index)).filter((key): key is string => key !== null);
  for (const key of keys) {
    const match = prefixes.find(([old]) => key === old || key.startsWith(`${old}-`));
    if (!match) continue;
    const target = match[1] + key.slice(match[0].length);
    if (localStorage.getItem(target) !== null) continue;
    const original = localStorage.getItem(key);
    if (original === null) continue;
    try {
      let migrated = original;
      try {
        const data = migrateWorkspaceData(JSON.parse(original)) as { state?: { accentKey?: string } };
        if (key === 'nest-theme' && data?.state?.accentKey === 'lawngreen') data.state.accentKey = 'pomegranate';
        migrated = JSON.stringify(data);
      } catch { /* Language values are plain strings. */ }
      localStorage.setItem(target, migrated);
      if (localStorage.getItem(target) === migrated) localStorage.removeItem(key);
    } catch { /* Keep the original if quota or browser privacy settings block copying. */ }
  }
}

export function readBrandStorage(key: string): string | null {
  const current = localStorage.getItem(key);
  if (current !== null) return current;
  const prefix = prefixes.find(([, next]) => key === next || key.startsWith(`${next}-`));
  if (!prefix) return null;
  const original = localStorage.getItem(prefix[0] + key.slice(prefix[1].length));
  if (original === null) return null;
  try { return JSON.stringify(migrateWorkspaceData(JSON.parse(original))); } catch { return original; }
}

export function isLegacyWorkspace(value: unknown): boolean {
  return Boolean(value && typeof value === 'object' && 'nestpad' in value && !('norpad' in value));
}
export function toLegacyWorkspace(value: unknown): Record<string, unknown> {
  const data = { ...(value as Record<string, unknown>) };
  if ('norpad' in data) { data.nestpad = data.norpad; delete data.norpad; }
  return data;
}
