import assert from 'node:assert/strict';
import { migrateBrowserStorage, migrateWorkspaceData, readBrandStorage } from '../src/lib/brandMigration.ts';
const entries = new Map([
  ['nest-outbox-alice', JSON.stringify({ revision: 7, data: { nestpad: { notes: [{id:'a',content:'Private unsaved work',notebookId:'nest-guide-v1'}],notebooks:[{id:'nest-guide-v1',title:'Guide'}] } }, base:{ nestpad:{notes:[]} } })],
  ['nest-language', 'en'],
  ['nest-theme', JSON.stringify({state:{accentKey:'teal'}})],
]);
globalThis.localStorage = { get length(){return entries.size;},key:index=>[...entries.keys()][index]??null,getItem:key=>entries.get(key)??null,setItem:(key,value)=>entries.set(key,value),removeItem:key=>entries.delete(key) };
migrateBrowserStorage();
const migrated=JSON.parse(entries.get('anordesk-outbox-alice'));
assert.equal(migrated.revision,7);
assert.equal(migrated.data.norpad.notes[0].content,'Private unsaved work');
assert.equal(migrated.data.norpad.notes[0].notebookId,'norpad-guide-v1');
assert.equal(migrated.data.norpad.notebooks[0].id,'norpad-guide-v1');
assert.deepEqual(migrated.base.norpad.notes,[]);
assert.equal(entries.get('anordesk-language'),'en');
assert.equal(entries.has('nest-outbox-alice'),false);
entries.delete('anordesk-theme');
entries.set('nest-theme',JSON.stringify({state:{accentKey:'lawngreen'}}));
migrateBrowserStorage();
assert.equal(JSON.parse(entries.get('anordesk-theme')).state.accentKey,'pomegranate','historical default adopts AnorDesk branding');
entries.set('nest-outbox-alice','older backup');
migrateBrowserStorage();
assert.equal(JSON.parse(entries.get('anordesk-outbox-alice')).revision,7,'existing newer backup is never overwritten');
entries.set('nest-outbox-bob','unsaved Bob work');
localStorage.setItem=()=>{throw new Error('quota');};
migrateBrowserStorage();
assert.equal(entries.get('nest-outbox-bob'),'unsaved Bob work','failed migration keeps the original draft');
assert.equal(readBrandStorage('anordesk-outbox-bob'),'unsaved Bob work','original draft is still readable when copying fails');
assert.equal(migrateWorkspaceData({norpad:{notes:['new']},nestpad:{notes:['old']}}).norpad.notes[0],'new');
assert.equal(migrateWorkspaceData({content:'nest-guide-v1'}).content,'nest-guide-v1','personal note text is not renamed');
delete globalThis.localStorage;
console.log('PASS: existing offline drafts, language and theme migrate safely; quota failure and newer copies preserve data');
