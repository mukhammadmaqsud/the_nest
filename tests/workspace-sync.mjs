import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const moduleUrl = source => `data:text/javascript;base64,${Buffer.from(source).toString('base64')}`;
const storage = new Map();
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key) } });
const events = new Map();
globalThis.document = { visibilityState: 'visible', addEventListener(name, listener) { events.set(name, listener); }, removeEventListener(name) { events.delete(name); } };
globalThis.window = { addEventListener(name, listener) { events.set(name, listener); }, removeEventListener(name) { events.delete(name); } };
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
const apiModule = moduleUrl('export const api = (...args) => globalThis.__syncTest.api(...args); export class ApiError extends Error {}');
let compiled = ts.transpileModule(readFileSync(new URL('../src/components/WorkspaceSync.tsx', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText;
const replacements = {
  '@/lib/timerDay': new URL('../src/lib/timerDay.ts', import.meta.url).href,
  '@/lib/brandMigration': new URL('../src/lib/brandMigration.ts', import.meta.url).href,
  '@/lib/workspaceMerge': new URL('../src/lib/workspaceMerge.ts', import.meta.url).href,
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
  let now = 1_000_000, revisions = 0, fullReads = 0, writes = 0;
  let remote = { data: { norpad: { notes: [], notebooks: [] } }, revision: 1 };
  const realNow = Date.now;
  Date.now = () => now;
  globalThis.__syncTest.api = async (path, options) => {
    if (path === '/workspace/revision/') { revisions++; return { revision: remote.revision }; }
    assert.equal(path, '/workspace/');
    if (options?.method === 'PUT') { writes++; remote = { data: JSON.parse(options.body).data, revision: remote.revision + 1 }; }
    else fullReads++;
    return remote;
  };
  const tick = async (milliseconds) => { now += milliseconds; periodicSave(); await new Promise(resolve => setTimeout(resolve, 0)); };
  try {
    WorkspaceSync({ children: null }); await new Promise(resolve => setTimeout(resolve, 0));
    assert.equal(fullReads, 1);
    await tick(11_000);
    assert.equal(revisions, 1); assert.equal(fullReads, 1, 'unchanged revisions never download the full workspace');
    remote = { data: { norpad: { notes: [{ id: 'remote', title: 'Other device change' }], notebooks: [] } }, revision: 2 };
    await tick(11_000);
    assert.equal(fullReads, 2); assert.equal(pad.notes[0].title, 'Other device change');
    document.visibilityState = 'hidden'; await tick(70_000);
    assert.equal(revisions, 2, 'hidden windows do not poll remote data');
    const beforeWrites = writes;
    globalThis.__syncTest.pad.setState({ notes: [{ id: 'remote', title: 'Background unsaved edit' }] });
    await tick(1500); assert.equal(writes, beforeWrites + 1, 'pending edits still save while hidden');
    document.visibilityState = 'visible'; events.get('visibilitychange')(); await new Promise(resolve => setTimeout(resolve, 0));
    assert.equal(revisions, 3, 'returning to the window checks for remote changes');
    await tick(70_000); assert.equal(revisions, 4);
    await tick(11_000); assert.equal(revisions, 4, 'idle windows use the slower interval');
    events.get('keydown')(); await tick(11_000); assert.equal(revisions, 5, 'active windows resume timely lightweight checks');
  } finally { Date.now = realNow; cleanup(); }
} finally {
  globalThis.setInterval = originalInterval;
  globalThis.clearInterval = originalClear;
  delete globalThis.__syncTest;
}
console.log('PASS: in-flight saves after workspace unmount preserve the old account backup and never capture the next account');
