import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const moduleUrl = source => `data:text/javascript;base64,${Buffer.from(source).toString('base64')}`;
const storage = new Map();
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key) } });
globalThis.window = { addEventListener() {}, removeEventListener() {} };
let guideCount = 0;
const pad = { notes: [], notebooks: [], activeNoteId: null, activeNotebookId: null, addGuide() { guideCount++; } };
const timer = { tick() {}, mode: 'pomodoro', settings: { pomodoro: 1500, shortBreak: 300, longBreak: 900 } };
const makeStore = state => {
  const listeners = new Set();
  return { getState: () => state, setState: patch => { Object.assign(state, patch); for (const listener of listeners) listener(); }, subscribe: listener => { listeners.add(listener); return () => listeners.delete(listener); }, persist: { setOptions() {} } };
};
let cleanup;
let periodicSave;
let resolvePut;
let putStarted = false;
let loadedWorkspace = { data: {}, revision: 0 };
globalThis.__syncTest = {
  pad: makeStore(pad), timer: makeStore(timer),
  useEffect: effect => { cleanup = effect(); },
  useState: value => [value, () => {}],
  api: async (path, options) => {
    assert.equal(path, '/workspace/');
    if (!options) return loadedWorkspace;
    putStarted = true;
    return new Promise(resolve => { resolvePut = resolve; });
  },
};
const react = moduleUrl('export const useEffect = globalThis.__syncTest.useEffect; export const useState = globalThis.__syncTest.useState;');
const stores = moduleUrl('export const useNorPadStore = globalThis.__syncTest.pad; export const useTimerStore = globalThis.__syncTest.timer; export const localDay = () => "2026-10-02"; export const useAuthStore = select => select({ user: { id: "alice" } });');
const apiModule = moduleUrl('export const api = globalThis.__syncTest.api; export class ApiError extends Error {}');
let compiled = ts.transpileModule(readFileSync(new URL('../src/components/WorkspaceSync.tsx', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText;
const replacements = {
  '@/lib/brandMigration': new URL('../src/lib/brandMigration.ts', import.meta.url).href,
  '@/lib/workspaceMerge': new URL('../src/lib/workspaceMerge.ts', import.meta.url).href,
  '@/components/GoogleDriveBackup': moduleUrl('export function GoogleDriveRuntime() { return null; }'),
  '@/components/ui/LoadingScreen': moduleUrl('export default function LoadingScreen() { return null; }'),
  'react': react,
  'react/jsx-runtime': import.meta.resolve('react/jsx-runtime'),
  '@/lib/api': apiModule,
  '@/i18n': new URL('../src/i18n/index.ts', import.meta.url).href,
  '@/lib/workspaceFlush': new URL('../src/lib/workspaceFlush.ts', import.meta.url).href,
  '@/store/useAuthStore': stores,
  '@/store/useNorPadStore': stores,
  '@/store/useTimerStore': stores,
};
for (const [key, value] of Object.entries(replacements)) compiled = compiled.replaceAll(`'${key}'`, JSON.stringify(value)).replaceAll(`"${key}"`, JSON.stringify(value));
const originalInterval = globalThis.setInterval;
const originalClear = globalThis.clearInterval;
globalThis.setInterval = callback => { periodicSave = callback; return 1; };
globalThis.clearInterval = () => {};
try {
  const { default: WorkspaceSync } = await import(moduleUrl(compiled));
  WorkspaceSync({ children: null });
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(guideCount, 1, 'a never-saved workspace gets one guide');
  globalThis.__syncTest.pad.setState({ notes: [{ id: 'a', title: 'Alice private note' }] });
  assert.ok(storage.has('anordesk-outbox-alice'), 'unsaved edits are retained locally');
  periodicSave();
  assert.equal(putStarted, true);
  const retained = storage.get('anordesk-outbox-alice');
  cleanup();
  globalThis.__syncTest.pad.setState({ notes: [{ id: 'b', title: 'Bob private note' }] });
  resolvePut({ revision: 1 });
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(storage.get('anordesk-outbox-alice'), retained, 'late response must not clear the old backup or replace it with the new account snapshot');
  assert.ok(!storage.get('anordesk-outbox-alice').includes('Bob private note'));
  storage.clear();
  for (const workspace of [
    { data: { norpad: { notes: [], notebooks: [] } }, revision: 1 },
    { data: { norpad: { notes: [{ id: 'existing' }], notebooks: [] } }, revision: 0 },
    { data: {}, revision: 2 },
  ]) {
    loadedWorkspace = workspace;
    WorkspaceSync({ children: null });
    await new Promise(resolve => setTimeout(resolve, 0));
    assert.equal(guideCount, 1, 'saved workspaces and existing notes must never be automatically seeded');
    cleanup();
  }
} finally {
  globalThis.setInterval = originalInterval;
  globalThis.clearInterval = originalClear;
  delete globalThis.__syncTest;
}
console.log('PASS: in-flight saves after workspace unmount preserve the old account backup and never capture the next account');
