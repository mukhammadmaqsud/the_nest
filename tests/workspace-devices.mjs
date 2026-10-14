import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
const url = source => `data:text/javascript;base64,${Buffer.from(source).toString('base64')}`;
const clone = value => JSON.parse(JSON.stringify(value));
const storage = new Map();
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key) } });
const events = new Map();
globalThis.window = { addEventListener: (name, fn) => events.set(name, fn), removeEventListener: name => events.delete(name) };
const makeStore = state => {
  const listeners = new Set();
  return { getState: () => state, setState: patch => { Object.assign(state, patch); for (const fn of listeners) fn(); }, subscribe: fn => { listeners.add(fn); return () => listeners.delete(fn); }, persist: { setOptions() {} } };
};
const n = (id, content) => ({ id, title: id, content, notebookId: null, createdAt: 1, updatedAt: 1 });
let remote = { data: { nestpad: { notes: [n('a', 'original'), n('b', 'original')], notebooks: [], onboardingVersion: 1 } }, revision: 1 };
let offline = false;
let periodic, cleanup;
const pad = makeStore({ addGuide() {}, notes: [n('previous-account', 'Previous account private text')], notebooks: [] });
const timer = makeStore({ tick() {} });
class ApiError extends Error { constructor(status) { super('request failed'); this.status = status; } }
globalThis.__devices = { pad, timer, ApiError,
  useEffect: effect => { cleanup = effect(); }, useState: value => [value, () => {}],
  api: async (_, options) => {
    if (offline) throw new ApiError(0);
    if (!options) return clone(remote);
    const submitted = JSON.parse(options.body);
    if (submitted.revision !== remote.revision) throw new ApiError(409);
    remote = { data: submitted.data, revision: remote.revision + 1 };
    return clone(remote);
  },
};
const hooks = url('export const useEffect = globalThis.__devices.useEffect; export const useState = globalThis.__devices.useState;');
const stores = url('export const useNestPadStore = globalThis.__devices.pad; export const useTimerStore = globalThis.__devices.timer; export const localDay = () => "2026-10-14"; export const useAuthStore = select => select({user: {id: "alice"}});');
const replacements = {
  'react': hooks, 'react/jsx-runtime': import.meta.resolve('react/jsx-runtime'),
  '@/lib/api': url('export const api = globalThis.__devices.api; export const ApiError = globalThis.__devices.ApiError;'),
  '@/lib/workspaceMerge': new URL('../src/lib/workspaceMerge.ts', import.meta.url).href,
  '@/lib/workspaceFlush': new URL('../src/lib/workspaceFlush.ts', import.meta.url).href,
  '@/i18n': new URL('../src/i18n/index.ts', import.meta.url).href,
  '@/store/useAuthStore': stores, '@/store/useNestPadStore': stores, '@/store/useTimerStore': stores,
  '@/components/ui/LoadingScreen': url('export default function LoadingScreen(){ return null; }'),
  '@/components/GoogleDriveBackup': url('export function GoogleDriveRuntime(){ return null; }'),
};
let compiled = ts.transpileModule(readFileSync(new URL('../src/components/WorkspaceSync.tsx', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText;
for (const [key, value] of Object.entries(replacements)) compiled = compiled.replaceAll(`'${key}'`, JSON.stringify(value)).replaceAll(`"${key}"`, JSON.stringify(value));
const oldInterval = globalThis.setInterval, oldClear = globalThis.clearInterval;
globalThis.setInterval = fn => { periodic = fn; return 1; };
globalThis.clearInterval = () => {};
const settle = () => new Promise(resolve => setTimeout(resolve, 0));
try {
  const { default: WorkspaceSync } = await import(url(compiled));
  WorkspaceSync({ children: null }); cleanup(); await settle();
  assert.equal(storage.has('nest-outbox-alice'), false, 'cleanup before account data loads must never cache the previous account under the next account');
  WorkspaceSync({ children: null }); await settle();
  assert.equal(pad.getState().notes[0].content, 'original');
  remote.data.nestpad.notes[0].content = 'phone edit'; remote.revision++;
  for (let i = 0; i < 3; i++) { periodic(); await settle(); }
  assert.equal(pad.getState().notes[0].content, 'phone edit', 'a clean desktop automatically receives phone changes');
  pad.setState({ notes: pad.getState().notes.map(note => note.id === 'b' ? { ...note, content: 'desktop edit' } : note) });
  remote.data.nestpad.notes.push(n('c', 'phone new note')); remote.revision++;
  periodic(); await settle();
  assert.equal(remote.data.nestpad.notes.find(note => note.id === 'b').content, 'desktop edit');
  assert.equal(remote.data.nestpad.notes.find(note => note.id === 'c').content, 'phone new note', 'a 409 automatically merges and retries');
  pad.setState({ notes: pad.getState().notes.map(note => note.id === 'a' ? { ...note, content: 'desktop simultaneous' } : note) });
  remote.data.nestpad.notes.find(note => note.id === 'a').content = 'phone simultaneous'; remote.revision++;
  periodic(); await settle();
  assert.ok(remote.data.nestpad.notes.some(note => note.content === 'desktop simultaneous'));
  assert.ok(remote.data.nestpad.notes.some(note => note.content === 'phone simultaneous'));
  assert.equal(storage.has('nest-outbox-alice'), false, 'successful merge clears the saved outbox');
  offline = true;
  pad.setState({ notes: [...pad.getState().notes, n('offline', 'offline text')] });
  periodic(); await settle();
  assert.ok(storage.get('nest-outbox-alice').includes('offline text'));
  offline = false;
  events.get('online')(); await settle();
  assert.ok(remote.data.nestpad.notes.some(note => note.id === 'offline'), 'coming online automatically uploads retained edits');
  assert.equal(storage.has('nest-outbox-alice'), false);
  cleanup();
} finally {
  globalThis.setInterval = oldInterval; globalThis.clearInterval = oldClear;
  delete globalThis.__devices;
}
console.log('PASS: background phone-to-desktop updates, conflict retry, both simultaneous versions and offline reconnection');
