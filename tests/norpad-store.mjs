import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const storage = new Map();
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key) } });
globalThis.window = { localStorage: globalThis.localStorage };
const source = readFileSync(new URL('../src/store/useNorPadStore.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText
  .replaceAll("'@/i18n'", JSON.stringify(new URL('../src/i18n/index.ts', import.meta.url).href))
  .replaceAll("'zustand'", JSON.stringify(import.meta.resolve('zustand')))
  .replaceAll("'zustand/middleware'", JSON.stringify(import.meta.resolve('zustand/middleware')));
const { useNorPadStore: store } = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`);
const s = () => store.getState();
s().createNote();
const unfiled = s().activeNoteId;
assert.equal(s().notes[0].notebookId, null);
s().createNotebook('Work');
const notebook = s().activeNotebookId;
s().createNote();
assert.equal(s().notes[0].notebookId, notebook);
s().setActiveNote(unfiled);
s().createNote();
assert.equal(s().notes[0].notebookId, null, 'unfiled selection stays unfiled despite existing notebooks');
s().setActiveNotebook(notebook);
s().createNote();
s().setActiveNotebook(null);
s().createNote();
assert.equal(s().notes[0].notebookId, null, 'unfiled header explicitly clears context');
s().createNote(notebook);
assert.equal(s().notes[0].notebookId, notebook, 'explicit notebook button wins');
const preserved = s().activeNoteId;
s().deleteNotebook(notebook);
assert.equal(s().notes.find(note => note.id === preserved).notebookId, null, 'deleting a notebook preserves its notes');
assert.ok(JSON.parse(storage.get('anordesk-pad')).state.notes.some(note => note.id === preserved));
const originals = s().notes.map(note => JSON.stringify(note));
s().addGuide();
assert.equal(s().notebooks.filter(item => item.id === 'norpad-guide-v1').length, 1);
assert.equal(s().notes.filter(note => note.notebookId === 'norpad-guide-v1').length, 3);
for (const note of s().notes.filter(note => note.notebookId === 'norpad-guide-v1')) {
  const doc = JSON.parse(note.content);
  assert.equal(doc.type, 'doc');
  assert.ok(doc.content.every(node => node.type === 'paragraph' && node.content[0].type === 'text'));
}
const afterGuide = s().notes.length;
s().addGuide();
assert.equal(s().notes.length, afterGuide, 'adding the guide repeatedly must not duplicate it');
assert.ok(originals.every(original => s().notes.some(note => JSON.stringify(note) === original)), 'guides never modify existing notes');
s().deleteNotebook('norpad-guide-v1');
assert.ok(s().notes.some(note => note.title && note.notebookId === null), 'guide notes behave like ordinary notes');
console.log('PASS: contextual note creation, unfiled header, explicit notebook and deletion persistence');
