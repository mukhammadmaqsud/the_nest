import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const uri = source => `data:text/javascript;base64,${Buffer.from(source).toString('base64')}`;
const imports = {
  'zustand': import.meta.resolve('zustand'), 'zustand/middleware': import.meta.resolve('zustand/middleware'),
  '@/i18n': new URL('../src/i18n/index.ts', import.meta.url).href,
  '@/lib/notebookColors': new URL('../src/lib/notebookColors.ts', import.meta.url).href,
  '@/lib/noteOrder': new URL('../src/lib/noteOrder.ts', import.meta.url).href,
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
for (const dependency of ['unified', 'remark-parse', 'remark-gfm']) imports[dependency] = import.meta.resolve(dependency);
imports['./markdown'] = compile('../src/modules/ruby/markdown.ts');
imports['@/modules/ruby/ruby'] = compile('../src/modules/ruby/ruby.ts');
const { replyDocument, studyHistory } = await import(imports['@/modules/ruby/ruby']);
imports['./ruby'] = imports['@/modules/ruby/ruby'];
imports['@/modules/norpad/utils'] = compile('../src/modules/norpad/utils.ts');
imports['@/modules/ruby/norpadContext'] = compile('../src/modules/ruby/norpadContext.ts');
const {noteContext, appendReply, MAX_NOTE_CONTEXT} = await import(imports['@/modules/ruby/norpadContext']);
const { pickIdeas } = await import(compile('../src/modules/ruby/ideas.ts'));
let recentIdeas = {}, ideasHistory = [];
for (let i = 0; i < 12; i++) {
  const next = pickIdeas(recentIdeas, () => 0);
  recentIdeas = next.recent; ideasHistory.push(next.ideas);
}
for (const mode of ['general', 'mentor', 'plan', 'practice']) {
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

  let payload, studyCalls = 0;
  const conversations = new Map();
  const fake = async (path, options) => {
    if (path === '/ruddy/conversations/') return { items: [...conversations.values()].map(({turns: _turns, pending: _pending, ...item}) => item), next: null };
    if (path === '/ruddy/study/') {
      studyCalls++; payload = JSON.parse(options.body);
      const saved = conversations.get(payload.conversationId) ?? { id: payload.conversationId, title: payload.prompt, updatedAt: '2026-10-23', turnCount: 0, turns: [], pending: null };
      if (!saved.turns.some(turn => turn.id === payload.requestId)) saved.turns.push({id: payload.requestId, prompt: payload.prompt, mode: payload.mode, reply, ...(payload.noteContext ? {noteContext:payload.noteContext} : {})});
      saved.turnCount = saved.turns.length; saved.pending = null; conversations.set(saved.id, saved);
      return { conversation: structuredClone(saved) };
    }
    const id = path.split('/').at(-2), saved = conversations.get(id);
    if (!saved) throw new ApiError('missing',404);
    if (options?.method === 'PATCH') { const patch = JSON.parse(options.body); if ('title' in patch) saved.title = patch.title; if ('pinned' in patch) saved.pinnedAt = patch.pinned ? '2026-10-27T10:00:00Z' : null; }
    if (options?.method === 'DELETE') { conversations.delete(id); return; }
    return structuredClone(saved);
  };
  globalThis.__rubyApi = fake;
  state().setDraft('Explain my topic'); await state().send();
  assert.equal(state().turns.length, 1); assert.equal(state().draft, '');
  assert.equal(hasUnsavedRubyWork(), false, 'answers are durable automatically and no longer require a NorPad save');
  assert.equal(payload.mode, 'general'); assert.equal(payload.prompt, 'Explain my topic');
  assert.ok(payload.conversationId && payload.requestId); assert.equal('history' in payload,false,'context is loaded from the owned server conversation');
  assert.ok([...storage.keys()].every(key => !storage.get(key).includes('First line')), 'browser storage contains selected IDs, never conversation text');
  const conversationId = state().conversationId;
  const id = state().turns[0].id;
  const noteId = state().save(id);
  assert.ok(noteId); assert.equal(flushed, 1);
  assert.equal(state().save(id), noteId); assert.equal(pad.getState().notes.length, 1, 'reopening a saved answer does not create duplicates');
  assert.equal(hasUnsavedRubyWork(), false, 'saved answers do not block app refresh');
  const document = JSON.parse(pad.getState().notes[0].content);
  assert.equal(document.content[0].content[0].text, '<img src=x onerror=alert(1)>', 'provider markup is stored as text, never executable HTML');
  assert.equal(document.content[1].content.find(node => node.text === 'line').text, 'line');
  assert.deepEqual(document.content[1].content.find(node => node.text === 'line').marks, [{ type: 'bold' }], 'Markdown formatting survives NorPad export');
  assert.equal(replyDocument(reply), pad.getState().notes[0].content);
  state().clear(); assert.equal(state().turns.length,0);
  await state().open(conversationId);assert.equal(state().turns.length,1);assert.equal(state().animatedId,null,'old answers reopen in full');
  assert.equal(state().save(id),noteId,'reopening a conversation retains export links in the session');
  const callsBeforeOpen = studyCalls;
  await state().rename(conversationId,'Django lessons');assert.equal(state().title,'Django lessons');await state().setPinned(conversationId,true);assert.ok(state().conversations.find(item=>item.id===conversationId).pinnedAt);await state().setPinned(conversationId,false);assert.equal(state().conversations.find(item=>item.id===conversationId).pinnedAt,null);assert.equal(studyCalls,callsBeforeOpen,'history actions do not generate answers');
  const otherId=crypto.randomUUID();conversations.set(otherId,{id:otherId,title:'Another subject',updatedAt:'2026-10-23',turnCount:0,turns:[],pending:null});
  state().setDraft('Draft for this conversation');await state().open(otherId);await state().open(conversationId);assert.equal(state().draft,'Draft for this conversation','switching conversations preserves unsent drafts in account session memory');state().setDraft('');

  const turns = Array.from({ length: 12 }, (_, i) => ({ id: String(i), mode: i === 11 ? 'plan' : 'explain', prompt: 'Question ' + i, reply }));
  const history = studyHistory(turns);
  assert.equal(history.length, 6); assert.equal(history[0].text, 'Question 9');
  assert.equal(history[4].text, 'Question 11', 'plan follow-ups retain the preceding explanation, across learning modes');
  assert.deepEqual(history.map(item => item.role), ['user', 'model', 'user', 'model', 'user', 'model']);
  assert.deepEqual(studyHistory([{ ...turns[0], reply: { ...reply, title: 'x'.repeat(8000) } }]), [], 'oversized context is not sent');

  globalThis.__rubyApi = async (path,options) => { if(path==='/ruddy/study/')throw new ApiError('generic', 429, { code: 'ruby_busy' });return fake(path,options); };
  state().setDraft('Keep this question'); await state().send();
  assert.equal(state().draft, 'Keep this question'); assert.equal(state().turns.length, 1); assert.equal(state().busy, false); assert.ok(state().error.includes('Gemini'));
  assert.equal(hasUnsavedRubyWork(), true, 'failed questions remain protected drafts');
  for (const [code, status, wording] of [['ruby_timeout', 504, 'kechikdi'], ['ruby_incomplete_response', 502, 'tugallanmay']]) {
    let generations = 0;
    globalThis.__rubyApi = async (path, options) => { if (path === '/ruddy/study/') { generations++; throw new ApiError('generic', status, { code }); } return fake(path, options); };
    state().setDraft('Recover this question'); await state().send();
    assert.equal(state().draft, 'Recover this question');
    assert.ok(state().error.includes(wording), code + ' has a specific explanation');
    assert.equal(state().busy, false); assert.equal(generations, 1, 'a failed attempt is not automatically repeated');
  }
  state().setDraft('Read a committed answer after a lost HTTP response');
  const beforeRecovery=studyCalls;
  globalThis.__rubyApi=async(path,options)=>{if(path==='/ruddy/study/'){await fake(path,options);throw new ApiError('network',0);}return fake(path,options);};
  await state().send();assert.equal(state().turns.length,2);assert.equal(state().draft,'');assert.equal(studyCalls,beforeRecovery+1,'lost responses are read back without automatically repeating generation');
  globalThis.__rubyApi=fake;
  await state().remove(conversationId);assert.equal(state().conversationId,null);assert.equal(conversations.has(conversationId),false);
  for (const mode of ['general', 'mentor', 'plan', 'practice']) {
    state().setMode(mode); state().setDraft('Mode request: ' + mode); await state().send();
    assert.equal(payload.mode, mode, 'the selected mode reaches the backend on every request');
    assert.equal('systemInstruction' in payload, false, 'roles remain server-owned');
  }
  const legacy = conversations.get(state().conversationId);
  legacy.turns[0].mode = 'explain';
  legacy.pending = { id: crypto.randomUUID(), mode: 'summary', prompt: 'Legacy draft', status: 'FAILED', errorCode: 'ruby_unavailable' };
  await state().open(legacy.id);
  assert.equal(state().turns[0].mode, 'mentor'); assert.equal(state().mode, 'mentor');
  assert.equal(state().draft, 'Legacy draft', 'old failed requests remain recoverable');
  state().clear();
  // A selected device-local page is the only added material. Flush active typing
  // before snapshotting, then preserve newer edits when appending the answer.
  const book='context-book', sourceId='selected-source';
  const rich={type:'doc',content:[{type:'codeBlock',attrs:{language:'css'},content:[{type:'text',text:'.box {\n    color: red;\n}'}]},
    {type:'details',attrs:{open:false},content:[{type:'detailsSummary',content:[{type:'text',text:'Folded title'}]},
      {type:'detailsContent',content:[{type:'paragraph',content:[{type:'text',text:'Hidden explanation',marks:[{type:'textColor',attrs:{color:'#60a5fa'}}]}]}]}]}]};
  pad.setState({notebooks:[{id:book,title:'CSS',createdAt:Date.now()}],notes:[{id:sourceId,title:'CSS notes',content:JSON.stringify(rich),notebookId:book,createdAt:1,updatedAt:1},
    {id:'private-other',title:'Other private page',content:'NEVER-ATTACHED-PRIVATE-TEXT',notebookId:null,createdAt:1,updatedAt:1}]});
  state().setAttachedNote(sourceId);state().setDraft('Organise this page');
  globalThis.__rubyFlush=()=>{flushed++;pad.getState().updateNote(sourceId,{title:'Latest title',content:JSON.stringify({...rich,content:[...rich.content,{type:'paragraph',content:[{type:'text',text:'Latest unsynced typing'}]}]})});};
  await state().send();
  assert.equal(payload.noteContext.id,sourceId);assert.equal(payload.noteContext.title,'Latest title');
  assert.ok(payload.noteContext.text.includes('Latest unsynced typing'),'snapshot includes the editor debounce buffer');
  assert.ok(payload.noteContext.text.includes('.box {\n    color: red;\n}'),'source indentation survives');
  assert.ok(payload.noteContext.text.includes('Hidden explanation'),'folded content is still part of the selected page');
  assert.ok(!JSON.stringify(payload).includes('NEVER-ATTACHED-PRIVATE-TEXT'));
  assert.equal(state().turns.at(-1).noteContext.id,sourceId);
  globalThis.__rubyFlush=()=>{flushed++;};
  const sourceTurn=state().turns.at(-1).id;
  const latestDoc={...rich,content:[...rich.content,{type:'paragraph',content:[{type:'text',text:'Edited after AI request'}]}]};
  pad.getState().updateNote(sourceId,{content:JSON.stringify(latestDoc)});
  assert.equal(state().appendToNote(sourceTurn),sourceId);
  const appendedDoc=JSON.parse(pad.getState().notes.find(note=>note.id===sourceId).content);
  assert.deepEqual(appendedDoc.content.slice(0,latestDoc.content.length),latestDoc.content,'append preserves all latest code, colors, folds and text');
  assert.equal(pad.getState().notes.find(note=>note.id===sourceId).title,'Latest title');
  state().appendToNote(sourceTurn);
  assert.deepEqual(JSON.parse(pad.getState().notes.find(note=>note.id===sourceId).content),appendedDoc,'repeat clicks never append the same answer twice');
  const exported=state().save(sourceTurn);assert.equal(pad.getState().notes.find(note=>note.id===exported).notebookId,book,'separate answer goes in the source notebook');
  const contextConversation=state().conversationId;
  state().setDraft('Context draft');await state().open(otherId);assert.equal(state().attachedNoteId,null);await state().open(contextConversation);
  assert.equal(state().attachedNoteId,sourceId,'switching history preserves each draft’s attachment');assert.equal(state().draft,'Context draft');
  state().setAttachedNote(null);state().setDraft('Without attaching another page');await state().send();assert.equal('noteContext' in payload,false,'detach stops adding fresh page snapshots');
  state().setAttachedNote('deleted-source');state().setDraft('Keep my question');const beforeMissing=studyCalls;await state().send();assert.equal(studyCalls,beforeMissing);assert.equal(state().draft,'Keep my question','missing source cannot silently send a different page');
  pad.getState().deleteNote(sourceId);assert.equal(state().appendToNote(sourceTurn),null,'deleted page is never recreated by appending');
  const long=noteContext({id:'long',title:'x'.repeat(250),content:'a'.repeat(MAX_NOTE_CONTEXT+1)});
  assert.equal(long.text.length,MAX_NOTE_CONTEXT);assert.equal(long.title.length,200);assert.equal(long.truncated,true,'oversized reference is explicitly marked partial');
  const emojiBoundary=noteContext({id:'emoji',title:'x'.repeat(199)+'🙂',content:'x'.repeat(MAX_NOTE_CONTEXT-1)+'🙂'});
  assert.equal(emojiBoundary.text.length,MAX_NOTE_CONTEXT-1);assert.equal(emojiBoundary.title.length,199,'clipping never sends an invalid half-surrogate to PostgreSQL');
  assert.equal(noteContext({id:'blank',title:'',content:''}).text,'');
  assert.equal(appendReply('{"type":"unsupported","content":[]}',reply),null,'unrecognised source format is never replaced');
  const tableText=noteContext({id:'table',title:'',content:JSON.stringify({type:'doc',content:[{type:'table',content:[{type:'tableRow',content:[{type:'tableCell',content:[{type:'paragraph',content:[{type:'text',text:'Term'}]}]},{type:'tableCell',content:[{type:'paragraph',content:[{type:'text',text:'Definition'}]}]}]}]}]})}).text;
  assert.equal(tableText,'Term\tDefinition','table cells stay separate in the model reference');
  assert.equal(JSON.parse(appendReply('Legacy first\nLegacy second',reply)).content[1].content[0].text,'Legacy second','legacy source is retained too');
  state().clear();assert.equal(state().attachedNoteId,null);
  assert.equal('personalKey' in state(), false, 'personal API credentials are no longer part of the client state');
  let resolveHistory;
  state().setAttachedNote('account-private-attachment');
  globalThis.__rubyApi=async()=>new Promise(resolve=>{resolveHistory=resolve;});
  const loading=state().refresh();account('charlie');resolveHistory({items:[{id:'bob-private',title:'Bob private history'}],next:null});await loading;
  assert.deepEqual(state().conversations,[],'a late history response cannot enter another account');
  assert.equal(state().attachedNoteId,null,'switching accounts clears the selected page too');
  account(null); assert.equal(state().turns.length, 0); assert.equal(state().draft, ''); assert.equal(state().save(id), null);
  assert.equal(hasUnsavedRubyWork(), false);
} finally {
  for (const key of ['__rubyAuth', '__rubyListeners', '__rubyApi', '__rubyFlush', 'localStorage', 'window']) delete globalThis[key];
}
console.log('PASS: bounded study history, formatted NorPad export, no duplicate saves, quota draft recovery and no cross-account AI response leaks');
