import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { isNotebookColor } from '../src/lib/notebookColors.ts';
import { inPageOrder } from '../src/lib/noteOrder.ts';

for (const invalid of ['#fff', 'red', null, '#12345678', '#123456\n', 'url(https://example.invalid)']) assert.equal(isNotebookColor(invalid), false);

const storage = new Map();
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key) } });
globalThis.window = { localStorage: globalThis.localStorage };
const source = readFileSync(new URL('../src/store/useNorPadStore.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText
  .replaceAll("'@/i18n'", JSON.stringify(new URL('../src/i18n/index.ts', import.meta.url).href))
  .replaceAll("'@/lib/notebookColors'", JSON.stringify(new URL('../src/lib/notebookColors.ts', import.meta.url).href))
  .replaceAll("'@/lib/noteOrder'", JSON.stringify(new URL('../src/lib/noteOrder.ts', import.meta.url).href))
  .replaceAll("'zustand'", JSON.stringify(import.meta.resolve('zustand')))
  .replaceAll("'zustand/middleware'", JSON.stringify(import.meta.resolve('zustand/middleware')));
const { useNorPadStore: store } = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`);
const s = () => store.getState();
s().createNote();
const unfiled = s().activeNoteId;
assert.equal(s().notes[0].notebookId, null);
s().createNotebook('Work');
const notebook = s().activeNotebookId;
const beforeSettings = JSON.stringify(s().notes);
s().updateNotebook(notebook, { title: '  Study notes  ', color: '#22D3EE' });
assert.equal(s().notebooks.find(book => book.id === notebook).title, 'Study notes');
assert.equal(s().notebooks.find(book => book.id === notebook).color, '#22d3ee');
assert.equal(JSON.parse(storage.get('anordesk-pad')).state.notebooks.find(book => book.id === notebook).color, '#22d3ee');
assert.equal(JSON.stringify(s().notes), beforeSettings, 'notebook settings must not alter its pages');
s().updateNotebook(notebook, { color: 'url(https://example.invalid)' });
assert.equal(s().notebooks.find(book => book.id === notebook).color, '#22d3ee', 'invalid CSS must never enter a notebook color');
s().updateNotebook(notebook, { color: undefined });
assert.equal('color' in s().notebooks.find(book => book.id === notebook), false, 'automatic color removes the saved override');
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
s().updateNote(preserved, { title: 'Private lesson', content: JSON.stringify({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Keep this highlighted text', marks: [{ type: 'highlight', attrs: { color: '#bbf7d0' } }] }] }] }) });
const originalNote = { ...s().notes.find(note => note.id === preserved) };
s().duplicateNote(preserved);
const duplicate = s().notes.find(note => note.id === s().activeNoteId);
assert.notEqual(duplicate.id, originalNote.id);
assert.equal(duplicate.content, originalNote.content, 'duplication preserves complete rich text and highlight colors');

assert.deepEqual(s().notes.find(note => note.id === preserved), originalNote, 'duplication never modifies the source');
s().createNotebook('Destination', '#fb923c');
const destination = s().activeNotebookId;
assert.equal(s().notebooks.find(book => book.id === destination).color, '#fb923c', 'new notebooks accept a selected color');
s().moveNote(duplicate.id, destination);
assert.equal(s().notes.find(note => note.id === duplicate.id).notebookId, destination);
assert.equal(s().activeNotebookId, destination, 'moving the active page updates creation context');
s().moveNote(duplicate.id, 'missing-notebook');
assert.equal(s().notes.find(note => note.id === duplicate.id).notebookId, destination, 'unknown destination cannot orphan a page');
s().moveNote(duplicate.id, null);
assert.equal(s().notes.find(note => note.id === duplicate.id).notebookId, null);
s().deleteNotebook(notebook);
assert.equal(s().notes.some(note => note.id === preserved), false, 'confirmed server deletion removes the notebook pages from the active library');
assert.equal(JSON.parse(storage.get('anordesk-pad')).state.notes.some(note => note.id === preserved), false);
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
assert.equal(s().notes.some(note => note.notebookId === 'norpad-guide-v1'), false, 'guide pages follow confirmed notebook removal');
assert.ok(originals.every(original => s().notes.some(note => JSON.stringify(note) === original)), 'removing a notebook preserves unrelated pages');
const utilsSource = readFileSync(new URL('../src/modules/norpad/utils.ts', import.meta.url), 'utf8');
const utilsCompiled = ts.transpileModule(utilsSource, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText.replaceAll("'@/i18n'", JSON.stringify(new URL('../src/i18n/index.ts', import.meta.url).href));
const { extractPlainText } = await import(`data:text/javascript;base64,${Buffer.from(utilsCompiled).toString('base64')}`);
const markedText = JSON.stringify({ type: 'doc', content: [
  { type: 'paragraph', content: [{ type: 'text', text: 'High', marks: [{ type: 'highlight', attrs: { color: '#bfdbfe' } }] }, { type: 'text', text: 'lighted word' }] },
  { type: 'paragraph', content: [{ type: 'text', text: 'Next line' }, { type: 'hardBreak' }, { type: 'text', text: 'After break' }] },
] });
assert.equal(extractPlainText(markedText), 'Highlighted word\nNext line\nAfter break', 'search and previews preserve whole words split across formatting marks and separate paragraphs');
s().createNote(null);
const colored = s().activeNoteId;
s().updateNote(colored, { color: '#60A5FA' });
assert.equal(s().notes.find(note => note.id === colored).color, '#60a5fa');
s().updateNote(colored, { color: 'url(invalid)' });
assert.equal(s().notes.find(note => note.id === colored).color, '#60a5fa');
s().duplicateNote(colored);
assert.equal(s().notes.find(note => note.id === s().activeNoteId).color, '#60a5fa');
s().moveNote(colored, null);
assert.equal(s().notes.find(note => note.id === colored).color, '#60a5fa');
s().updateNote(colored, { color: undefined });
assert.equal('color' in s().notes.find(note => note.id === colored), false);

assert.equal(duplicate.notebookId, originalNote.notebookId);
const sequence=[{id:'later',createdAt:3,updatedAt:1},{id:'first',createdAt:1,updatedAt:100},{id:'middle',createdAt:2,updatedAt:200}];
assert.deepEqual(inPageOrder(sequence).map(note=>note.id),['first','middle','later']);
sequence[2].updatedAt=Date.now();assert.deepEqual(inPageOrder(sequence).map(note=>note.id),['first','middle','later'],'editing or viewing never changes page order');
assert.deepEqual(inPageOrder([...sequence].reverse()).map(note=>note.id),['first','middle','later'],'remote array order cannot reorder the library');
assert.deepEqual(inPageOrder([{id:'b',createdAt:1},{id:'a',createdAt:1}]).map(note=>note.id),['a','b'],'same-time pages have a deterministic tie-break');
assert.equal(sequence[0].id,'later','ordering does not mutate the persisted array');
s().setNotebookExpanded(destination, true);
assert.ok(s().expandedNotebookIds.includes(destination));
assert.ok(JSON.parse(storage.get('anordesk-pad')).state.expandedNotebookIds.includes(destination),'expanded notebooks persist locally');
s().setNotebookExpanded(destination, false);assert.ok(!s().expandedNotebookIds.includes(destination),'explicit collapse is respected');
s().setNotebookExpanded('not-a-notebook',true);assert.ok(!s().expandedNotebookIds.includes('not-a-notebook'));
s().setNotebookExpanded(destination,true);s().deleteNotebook(destination);assert.ok(!s().expandedNotebookIds.includes(destination),'deleted notebook is removed from expansion state');
console.log('PASS: note creation, duplication, move, safe notebook deletion, guides and rich-text search');
