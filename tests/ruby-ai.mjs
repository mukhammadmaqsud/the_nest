import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const uri = source => `data:text/javascript;base64,${Buffer.from(source).toString('base64')}`;
const imports = {
  'zustand': import.meta.resolve('zustand'), 'zustand/middleware': import.meta.resolve('zustand/middleware'),
  '@/i18n': new URL('../src/i18n/index.ts', import.meta.url).href,
  '@/lib/notebookColors': new URL('../src/lib/notebookColors.ts', import.meta.url).href,
};
function compile(path) {
  let code = ts.transpileModule(readFileSync(new URL(path, import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
  for (const [key, value] of Object.entries(imports)) code = code.replaceAll(`'${key}'`, JSON.stringify(value));
  return uri(code);
}
const storage = new Map();
globalThis.localStorage = { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key) };
globalThis.window = { localStorage };
globalThis.__rubyAuth = { user: { id: 'alice' } };
globalThis.__rubyListeners = [];
imports['./useAuthStore'] = uri('export const useAuthStore = {getState: () => globalThis.__rubyAuth, subscribe: callback => globalThis.__rubyListeners.push(callback)};');
imports['@/lib/api'] = uri('export class ApiError extends Error {constructor(message,status,details){super(message);this.status=status;this.details=details;}} export const api = (...args) => globalThis.__rubyApi(...args);');
imports['./useNorPadStore'] = compile('../src/store/useNorPadStore.ts');
let flushed = 0;
globalThis.__rubyFlush = () => { flushed++; };
imports['@/lib/workspaceFlush'] = uri('export const flushPendingEditor = () => globalThis.__rubyFlush();');
imports['@/modules/ruby/ruby'] = compile('../src/modules/ruby/ruby.ts');
const { replyDocument, studyHistory } = await import(imports['@/modules/ruby/ruby']);
imports['./ruby'] = imports['@/modules/ruby/ruby'];
const { pickIdeas } = await import(compile('../src/modules/ruby/ideas.ts'));
let recentIdeas = {}, ideasHistory = [];
for (let i = 0; i < 12; i++) {
  const next = pickIdeas(recentIdeas, () => 0);
  recentIdeas = next.recent; ideasHistory.push(next.ideas);
}
for (const mode of ['explain', 'summary', 'plan', 'practice']) {
  for (let start = 0; start <= 6; start++) assert.equal(new Set(ideasHistory.slice(start, start + 6).map(set => set[mode])).size, 6, 'suggestions exhaust each mode’s topics before repeating');
}
const { useNorPadStore: pad } = await import(imports['./useNorPadStore']);
const { ApiError } = await import(imports['@/lib/api']);
const { useRubyStore: ruby, hasUnsavedRubyWork } = await import(compile('../src/store/useRubyStore.ts'));
const reply = { title: 'Test lesson', sections: [{ heading: '<img src=x onerror=alert(1)>', body: 'First line\nSecond **line**' }], question: 'Your turn?' };
const state = () => ruby.getState();
function account(id) { const previous = globalThis.__rubyAuth; globalThis.__rubyAuth = { user: id ? { id } : null }; globalThis.__rubyListeners.forEach(listener => listener(__rubyAuth, previous)); }
try {
  let resolveOld, oldSignal;
  globalThis.__rubyApi = async (path, options) => { oldSignal = options.signal; return new Promise(resolve => { resolveOld = resolve; }); };
  state().setDraft('Alice private question'); const old = state().send();
  assert.equal(state().busy, true); account('bob');
  assert.equal(oldSignal.aborted, true); assert.equal(state().draft, '');
  resolveOld({ reply }); await old;
  assert.deepEqual(state().turns, [], 'late responses never appear in another account');

  let payload;
  globalThis.__rubyApi = async (path, options) => { assert.equal(path, '/ruby/study/'); payload = JSON.parse(options.body); return { reply }; };
  state().setDraft('Explain my topic'); await state().send();
  assert.equal(state().turns.length, 1); assert.equal(state().draft, '');
  assert.equal(hasUnsavedRubyWork(), true, 'finished but unsaved answers block app refresh even outside Ruby');
  assert.deepEqual(payload, { mode: 'explain', language: 'uz', prompt: 'Explain my topic', history: [] });
  assert.equal(storage.has('anordesk-ruby'), false, 'AI conversations are not persisted');
  const id = state().turns[0].id;
  const noteId = state().save(id);
  assert.ok(noteId); assert.equal(flushed, 1);
  assert.equal(state().save(id), noteId); assert.equal(pad.getState().notes.length, 1, 'reopening a saved answer does not create duplicates');
  assert.equal(hasUnsavedRubyWork(), false, 'saved answers do not block app refresh');
  const document = JSON.parse(pad.getState().notes[0].content);
  assert.equal(document.content[0].content[0].text, '<img src=x onerror=alert(1)>', 'provider markup is stored as text, never executable HTML');
  assert.equal(document.content[2].content[0].text, 'Second **line**');
  assert.equal(replyDocument(reply), pad.getState().notes[0].content);

  const turns = Array.from({ length: 12 }, (_, i) => ({ id: String(i), mode: i === 11 ? 'plan' : 'explain', prompt: 'Question ' + i, reply }));
  const history = studyHistory(turns, 'explain');
  assert.equal(history.length, 6); assert.equal(history[0].text, 'Question 8');
  assert.deepEqual(history.map(item => item.role), ['user', 'model', 'user', 'model', 'user', 'model']);
  assert.deepEqual(studyHistory([{ ...turns[0], reply: { ...reply, title: 'x'.repeat(8000) } }], 'explain'), [], 'oversized context is not sent');

  globalThis.__rubyApi = async () => { throw new ApiError('generic', 429, { code: 'ruby_busy' }); };
  state().setDraft('Keep this question'); await state().send();
  assert.equal(state().draft, 'Keep this question'); assert.equal(state().turns.length, 1); assert.equal(state().busy, false); assert.ok(state().error.includes('Gemini'));
  assert.equal(hasUnsavedRubyWork(), true, 'failed questions remain protected drafts');
  account(null); assert.equal(state().turns.length, 0); assert.equal(state().draft, ''); assert.equal(state().save(id), null);
  assert.equal(hasUnsavedRubyWork(), false);
} finally {
  for (const key of ['__rubyAuth', '__rubyListeners', '__rubyApi', '__rubyFlush', 'localStorage', 'window']) delete globalThis[key];
}
console.log('PASS: bounded study history, plain-text NorPad export, no duplicate saves, quota draft recovery and no cross-account AI response leaks');
