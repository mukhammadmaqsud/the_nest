import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { migrateWorkspaceData, toLegacyWorkspace, isLegacyWorkspace } from '../src/lib/brandMigration.ts';
import { flushWorkspace } from '../src/lib/workspaceFlush.ts';
const url = source => `data:text/javascript;base64,${Buffer.from(source).toString('base64')}`;
const clone = value => JSON.parse(JSON.stringify(value));
const storage = new Map();
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key) } });
const events = new Map();
const documentEvents = new Map();
globalThis.document = { visibilityState: 'visible', addEventListener:(name,fn)=>documentEvents.set(name,fn), removeEventListener:name=>documentEvents.delete(name) };
globalThis.window = { addEventListener: (name, fn) => events.set(name, fn), removeEventListener: name => events.delete(name) };
const makeStore = state => {
  const listeners = new Set();
  return { getState: () => state, setState: patch => { Object.assign(state, patch); for (const fn of listeners) fn(); }, subscribe: fn => { listeners.add(fn); return () => listeners.delete(fn); }, persist: { setOptions() {} } };
};
const n = (id, content) => ({ id, title: id, content, notebookId: null, createdAt: 1, updatedAt: 1 });
let remote = { data: { norpad: { notes: [n('a', 'original'), n('b', 'original')], notebooks: [], onboardingVersion: 1 } }, revision: 1 };
let reads = 0;
let offline = false;
let legacyWire = false;
let alwaysConflict = false;
const respond = value => clone(legacyWire ? { ...value, data: toLegacyWorkspace(value.data) } : value);
let periodic, cleanup;
const pad = makeStore({ addGuide() {}, notes: [n('previous-account', 'Previous account private text')], notebooks: [] });
const timer = makeStore({ tick() {} });
class ApiError extends Error { constructor(messageOrStatus, status = messageOrStatus) { super('request failed'); this.status = status; } }
globalThis.__devices = { pad, timer, ApiError,
  useEffect: effect => { cleanup = effect(); }, useState: value => [value, () => {}],
  api: async (path, options) => {
    if (offline) throw new ApiError(0);
    if (path === '/workspace/revision/') {
      if (legacyWire) throw new ApiError(404);
      return { revision: remote.revision };
    }
    if (!options) { reads++; return respond(remote); }
    if (alwaysConflict) throw new ApiError(409);
    const submitted = JSON.parse(options.body);
    if (legacyWire) assert.ok(isLegacyWorkspace(submitted.data), 'new frontend uses the supported wire format during a backend rollout');
    submitted.data = migrateWorkspaceData(submitted.data);
    if (submitted.revision !== remote.revision) throw new ApiError(409);
    remote = { ...remote, data: submitted.data, revision: remote.revision + 1 };
    return respond(remote);
  },
};
const hooks = url('export const useEffect = globalThis.__devices.useEffect; export const useState = globalThis.__devices.useState;');
const stores = url('export const useNorPadStore = globalThis.__devices.pad; export const useTimerStore = globalThis.__devices.timer; export const localDay = () => "2026-10-14"; export const useAuthStore = select => select(globalThis.__devices.auth ?? {user: {id: "alice"}});');
const replacements = {
  'react': hooks, 'react/jsx-runtime': import.meta.resolve('react/jsx-runtime'),
  '@/lib/api': url('export const api = globalThis.__devices.api; export const ApiError = globalThis.__devices.ApiError;'),
  '@/lib/timerDay': new URL('../src/lib/timerDay.ts', import.meta.url).href,
  '@/lib/brandMigration': new URL('../src/lib/brandMigration.ts', import.meta.url).href,
  '@/lib/workspaceMerge': new URL('../src/lib/workspaceMerge.ts', import.meta.url).href,
  '@/lib/workspaceFlush': new URL('../src/lib/workspaceFlush.ts', import.meta.url).href,
  '@/i18n': new URL('../src/i18n/index.ts', import.meta.url).href,
  '@/store/useAuthStore': stores, '@/store/useNorPadStore': stores, '@/store/useTimerStore': stores,
  '@/components/ui/LoadingScreen': url('export default function LoadingScreen(){ return null; }'),
};
let compiled = ts.transpileModule(readFileSync(new URL('../src/components/WorkspaceSync.tsx', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText;
for (const [key, value] of Object.entries(replacements)) compiled = compiled.replaceAll(`'${key}'`, JSON.stringify(value)).replaceAll(`"${key}"`, JSON.stringify(value));
const oldInterval = globalThis.setInterval, oldClear = globalThis.clearInterval, oldNow = Date.now;
let now = Date.now();
Date.now = () => now;
globalThis.setInterval = fn => { periodic = () => { now += 1500; fn(); }; return 1; };
globalThis.clearInterval = () => {};
const settle = () => new Promise(resolve => setTimeout(resolve, 0));
try {
  const { default: WorkspaceSync } = await import(url(compiled));
  WorkspaceSync({ children: null }); cleanup(); await settle();
  assert.equal(storage.has('anordesk-outbox-alice'), false, 'cleanup before account data loads must never cache the previous account under the next account');
  remote.data.norpad.notebooks = [{id:'local-book',title:'Local book',createdAt:1}];
  storage.set('anordesk-pad-alice',JSON.stringify({state:{expandedNotebookIds:['local-book','deleted-book'],activeNoteId:'b',activeNotebookId:'local-book'},version:1}));
  WorkspaceSync({ children: null }); await settle();
  assert.deepEqual(pad.getState().expandedNotebookIds,['local-book'],'expanded notebooks restore only valid IDs for the current account');
  assert.equal(pad.getState().activeNoteId,'b','view-only local selection survives reopening even if it was not uploaded');
  assert.equal(pad.getState().notes[0].content, 'original');
  remote.data.norpad.notes[0].content = 'phone edit'; remote.revision++;
  for (let i = 0; i < 8; i++) { periodic(); await settle(); }
  assert.equal(pad.getState().notes[0].content, 'phone edit', 'a clean desktop automatically receives phone changes');
  pad.setState({ notes: pad.getState().notes.map(note => note.id === 'b' ? { ...note, content: 'desktop edit' } : note) });
  remote.data.norpad.notes.push(n('c', 'phone new note')); remote.revision++;
  periodic(); await settle();
  assert.equal(remote.data.norpad.notes.find(note => note.id === 'b').content, 'desktop edit');
  assert.equal(remote.data.norpad.notes.find(note => note.id === 'c').content, 'phone new note', 'a 409 automatically merges and retries');
  pad.setState({ notes: pad.getState().notes.map(note => note.id === 'a' ? { ...note, content: 'desktop simultaneous' } : note) });
  remote.data.norpad.notes.find(note => note.id === 'a').content = 'phone simultaneous'; remote.revision++;
  periodic(); await settle();
  assert.ok(remote.data.norpad.notes.some(note => note.content === 'desktop simultaneous'));
  assert.ok(remote.data.norpad.notes.some(note => note.content === 'phone simultaneous'));
  assert.equal(storage.has('anordesk-outbox-alice'), false, 'successful merge clears the saved outbox');
  offline = true;
  pad.setState({ notes: [...pad.getState().notes, n('offline', 'offline text')] });
  periodic(); await settle();
  assert.ok(storage.get('anordesk-outbox-alice').includes('offline text'));
  offline = false;
  events.get('online')(); await settle();
  assert.ok(remote.data.norpad.notes.some(note => note.id === 'offline'), 'coming online automatically uploads retained edits');
  assert.equal(storage.has('anordesk-outbox-alice'), false);
  remote.data.timer = { ...remote.data.timer, task: 'Phone focus task', history: [{id:'focus-phone',task:'Phone focus task',focusSeconds:1500,completedAt:Date.UTC(2026,9,14,12)}], dailyTotals: {'2026-10-14': {focusSeconds:1500,completedSessions:1}} };
  remote.revision++;
  const readsBeforeHidden = reads;
  document.visibilityState = 'hidden'; documentEvents.get('visibilitychange')(); await settle();
  assert.equal(reads, readsBeforeHidden, 'hiding the tab does not start a remote request');
  document.visibilityState = 'visible'; documentEvents.get('visibilitychange')(); await settle();
  assert.equal(timer.getState().task, 'Phone focus task', 'returning to a tab immediately fetches the phone timer task');
  assert.equal(timer.getState().history[0].id, 'focus-phone');
  assert.equal(timer.getState().dailyTotals['2026-10-14'].focusSeconds, 1500);
  pad.setState({notebooks:[...pad.getState().notebooks,{id:'desktop-folder',title:'Desktop folder',createdAt:1}]});
  remote.data.norpad.notebooks.push({id:'phone-folder',title:'Phone folder',createdAt:1}); remote.revision++;
  events.get('focus')(); await settle();
  assert.deepEqual(new Set(remote.data.norpad.notebooks.map(book=>book.id)),new Set(['local-book','desktop-folder','phone-folder']),'concurrent folders are both preserved');
  timer.setState({task:'Desktop focus task',dailyGoalMinutes:240});
  periodic(); await settle();
  assert.equal(remote.data.timer.task,'Desktop focus task');
  assert.equal(remote.data.timer.dailyGoalMinutes,240);
  cleanup();
  storage.clear();
  legacyWire = true;
  remote = {data:{norpad:{notes:[n('rollout','Existing server notes')],notebooks:[]}},revision:10};
  WorkspaceSync({children:null}); await settle();
  assert.equal(pad.getState().notes[0].content,'Existing server notes','old backend snapshots remain visible during rollout');
  pad.setState({notes:[...pad.getState().notes,n('rollout-new','New frontend edit')]});
  periodic(); await settle();
  assert.ok(remote.data.norpad.notes.some(note=>note.id==='rollout-new'));
  legacyWire = false;
  remote.data.norpad.notes.push(n('upgraded','Backend upgraded')); remote.revision++;
  for(let i=0;i<8;i++){periodic();await settle();}
  assert.ok(pad.getState().notes.some(note=>note.id==='upgraded'));
  pad.setState({notes:[...pad.getState().notes,n('pending-trash','Last draft must be saved before trash')]});
  alwaysConflict = true;
  await assert.rejects(flushWorkspace(true), error => error.status === 409, 'exhausted conflict retries must not report a successful save before a destructive action');
  assert.ok(storage.get('anordesk-outbox-alice').includes('Last draft must be saved before trash'));
  assert.ok(!remote.data.norpad.notes.some(note=>note.id==='pending-trash'));
  alwaysConflict = false;
  await flushWorkspace(true);
  assert.ok(remote.data.norpad.notes.some(note=>note.id==='pending-trash'));
  assert.equal(storage.has('anordesk-outbox-alice'), false);
  // An older backend must never receive a field its strict schema rejects.
  assert.equal('sessionDay' in remote.data.timer,false);
  remote.timerSessionDay=true;remote.revision++;
  await flushWorkspace(true);
  assert.equal(typeof remote.data.timer.sessionDay,'string','first supported read persists the missing cycle date without requiring a document edit');
  timer.setState({sessionDay:'2026-11-13'});
  await flushWorkspace();
  assert.equal(remote.data.timer.sessionDay,'2026-11-13','a date-only transition is uploaded on a supported backend');
  assert.ok(!('expandedNotebookIds' in remote.data.norpad),'local folder preferences never enter workspace uploads');
  cleanup();
  // Cold offline reopening uses a verified per-account base, not the generic
  // in-memory store or another user's persisted workspace.
  const beforeOfflineReads = reads;
  globalThis.__devices.auth = { user: { id: 'alice' }, offlineSession: true };
  offline = true;
  pad.setState({ notes: [n('wrong-memory', 'Unrelated account memory')] });
  WorkspaceSync({ children: null }); await settle();
  assert.equal(reads, beforeOfflineReads);
  assert.ok(!pad.getState().notes.some(note => note.id === 'wrong-memory'));
  pad.setState({ notes: [...pad.getState().notes, n('cold-offline', 'Saved without internet')] });
  timer.setState({ task: 'Offline focus task' });
  cleanup();
  pad.setState({ notes: [] });
  WorkspaceSync({ children: null }); await settle();
  assert.ok(pad.getState().notes.some(note => note.id === 'cold-offline'));
  assert.equal(timer.getState().task, 'Offline focus task');
  await assert.rejects(flushWorkspace(true), error => error.status === 0, 'offline flush cannot pretend the server archived or restored trash');
  cleanup();
  remote.data.norpad.notes.push(n('other-device-while-offline', 'Changed remotely')); remote.revision++;
  offline = false;
  globalThis.__devices.auth.offlineSession = false;
  WorkspaceSync({ children: null }); await settle(); periodic(); await settle();
  assert.ok(remote.data.norpad.notes.some(note => note.id === 'cold-offline'));
  assert.ok(remote.data.norpad.notes.some(note => note.id === 'other-device-while-offline'));
  assert.equal(remote.data.timer.task, 'Offline focus task');
  assert.equal(storage.has('anordesk-outbox-alice'), false);
  cleanup();
  globalThis.__devices.auth = { user: { id: 'bob' }, offlineSession: true };
  offline = true;
  WorkspaceSync({ children: null }); await settle(); cleanup();
  assert.equal(storage.has('anordesk-outbox-bob'), false, 'missing Bob cache must not claim Alice data');
} finally {
  globalThis.setInterval = oldInterval; globalThis.clearInterval = oldClear;
  Date.now = oldNow;
  delete globalThis.__devices;
  delete globalThis.document;
}
console.log('PASS: background phone-to-desktop updates, conflict retry, both simultaneous versions, offline reconnection, folders and timer visibility/focus sync');
