import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const storage = new Map([['anordesk-theme', JSON.stringify({ state: { accentKey: 'white', accent: { hex: '#f4f4f5', text: '#ffffff' } }, version: 0 })]]);
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key) } });
globalThis.window = { localStorage: globalThis.localStorage };
const properties = new Map();
globalThis.document = { documentElement: { dataset: {}, style: { setProperty: (key, value) => properties.set(key, value) } } };
const source = readFileSync(new URL('../src/store/useThemeStore.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText
  .replaceAll("'@/i18n'", JSON.stringify(new URL('../src/i18n/index.ts', import.meta.url).href))
  .replaceAll("'zustand'", JSON.stringify(import.meta.resolve('zustand')))
  .replaceAll("'zustand/middleware'", JSON.stringify(import.meta.resolve('zustand/middleware')));
const load = id => import(`data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}#${id}`);
const { useThemeStore: store, ACCENT_PRESETS, WORKSPACE_THEME_KEYS, initTheme } = await load('initial');
assert.equal(store.getState().accent, ACCENT_PRESETS.white, 'old cached palette must hydrate the current contrast tokens');
assert.equal(properties.get('--accent-foreground'), '#09090b');
const luminance = hex => hex.slice(1).match(/.{2}/g).map(channel => {
  const value = parseInt(channel, 16) / 255;
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}).reduce((sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index], 0);
for (const [key, preset] of Object.entries(ACCENT_PRESETS)) {
  store.getState().setAccent(key);
  const values = [luminance(preset.hex), luminance(preset.foreground)].sort((a, b) => a - b);
  const contrast = (values[1] + 0.05) / (values[0] + 0.05);
  assert.ok(contrast >= 4.5, `${key}: normal button text needs sufficient contrast (${contrast})`);
  assert.equal(properties.get('--accent'), preset.hex);
  assert.equal(properties.get('--accent-foreground'), preset.foreground);
  assert.equal(properties.get('--accent-secondary'), preset.secondary);
  assert.equal(properties.get('--accent-tertiary'), preset.tertiary ?? preset.secondary);
  assert.equal(properties.get('--theme-canvas'), preset.canvas ?? '#0a0a0a');
  assert.ok(properties.get('--accent-gradient').includes(preset.secondary));
  assert.match(properties.get('--accent-rgb'), /^\d+ \d+ \d+$/);
}
store.getState().setAccent('rose');
assert.equal(properties.get('--accent-gradient'), 'linear-gradient(120deg, rgba(240, 91, 155, 0.12), color-mix(in srgb, #95396c 22%, #111115), color-mix(in srgb, #d94fa5 18%, #111115))', 'original pink surface gradient is restored');
assert.equal(properties.get('--theme-chrome'), 'linear-gradient(115deg, color-mix(in srgb, #f05b9b 8%, transparent), color-mix(in srgb, #95396c 6%, transparent), color-mix(in srgb, #d94fa5 8%, transparent))', 'original pink chrome is restored');
store.getState().setAccent('white');
initTheme();
const reloaded = await load('reload');
assert.equal(reloaded.useThemeStore.getState().accentKey, 'white');
assert.equal(properties.get('--accent-foreground'), '#09090b');
assert.deepEqual([...WORKSPACE_THEME_KEYS], ['pomegranate', 'blue', 'violet', 'lawngreen', 'rose', 'cyberpunk', 'white', 'new-year'], 'Anor is a selectable theme among exactly eight choices');
assert.equal(Object.keys(ACCENT_PRESETS).length, 8);
assert.deepEqual(Object.keys(ACCENT_PRESETS), ['pomegranate', 'blue', 'violet', 'lawngreen', 'rose', 'cyberpunk', 'white', 'new-year']);
assert.equal(ACCENT_PRESETS.rose.hex, '#f05b9b');
assert.equal(ACCENT_PRESETS.cyberpunk.hex, '#facc15');
assert.equal(ACCENT_PRESETS['new-year'].hex, '#e9b872');
assert.equal(ACCENT_PRESETS['new-year'].canvas, '#070d12');
assert.equal(ACCENT_PRESETS['new-year'].foreground, '#070d12');
assert.ok(!properties.get('--theme-chrome').includes(ACCENT_PRESETS.cyberpunk.tertiary), 'returning to White clears neon chrome');
assert.equal(properties.get('--theme-ambient-opacity'), '0.3');
assert.notEqual(ACCENT_PRESETS.cyberpunk.hex, ACCENT_PRESETS.cyberpunk.secondary);
storage.set('anordesk-theme', JSON.stringify({ state: { accentKey: 'amber' }, version: 0 }));
const migrated = await load('old-amber');
assert.equal(migrated.useThemeStore.getState().accentKey, 'cyberpunk', 'removed gold selection migrates to Cyberpunk');
assert.equal(properties.get('--accent-secondary'), ACCENT_PRESETS.cyberpunk.secondary);
assert.ok(properties.get('--theme-chrome').includes(ACCENT_PRESETS.cyberpunk.tertiary));
assert.equal(properties.get('--theme-ambient-opacity'), '0.75');
storage.set('anordesk-theme', JSON.stringify({ state: { accentKey: 'unknown' }, version: 0 }));
const fallback = await load('invalid');
assert.equal(fallback.useThemeStore.getState().accentKey, 'pomegranate');
storage.delete('anordesk-theme');
const fresh = await load('new-device');
assert.equal(fresh.useThemeStore.getState().accentKey, 'pomegranate', 'new devices default to Pomegranate');
storage.set('anordesk-theme', JSON.stringify({ state: { accentKey: 'teal' }, version: 0 }));
const rebranded = await load('old-default');
assert.equal(rebranded.useThemeStore.getState().accentKey, 'lawngreen', 'removed Ocean selection migrates to LawnGreen');
assert.equal(properties.get('--accent'), '#7cfc00');
storage.set('anordesk-theme', JSON.stringify({ state: { accentKey: 'violet' }, version: 0 }));
const selected = await load('selected-violet');
assert.equal(selected.useThemeStore.getState().accentKey, 'violet', 'existing choices are preserved');
assert.equal(properties.get('--accent-highlight-muted'), 'transparent', 'switching away clears Cyberpunk highlights');
console.log('PASS: all accent foregrounds meet 4.5:1 contrast; legacy hydration, reload, invalid palette and color tokens');
