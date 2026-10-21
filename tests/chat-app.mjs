import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

const source = ts.transpileModule(readFileSync(new URL('../src/lib/chatReturn.ts', import.meta.url), 'utf8'), { compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022} }).outputText;
const navigation = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);
const smsSource = ts.transpileModule(readFileSync(new URL('../src/lib/smsInvite.ts', import.meta.url), 'utf8'), { compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022} }).outputText;
const sms = await import(`data:text/javascript;base64,${Buffer.from(smsSource).toString('base64')}`);
for (const number of ['+998 (90) 123-45-67', '+998901234567']) {
  const android = sms.smsInviteUrl(number, 'AnorDesk & men: https://anordesk.uz/chat', 'Android');
  assert.equal(android.split('?')[0], 'sms:+998901234567');
  assert.equal(new URLSearchParams(android.split('?')[1]).get('body'), 'AnorDesk & men: https://anordesk.uz/chat');
  assert.ok(sms.smsInviteUrl(number, 'Join', 'iPhone').startsWith('sms:+998901234567&body='));
}
for (const number of ['998901234567', '+998?body=evil', '+998901234567,1234', 'javascript:alert(1)', '+0']) assert.equal(sms.smsInviteUrl(number, 'Join', 'Android'), null);
assert.ok(sms.smsInviteUrl('', 'Join', 'Android').startsWith('sms:?body='));
const values = new Map();
globalThis.sessionStorage = {getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value),removeItem:key=>values.delete(key)};
try {
  for (const path of ['/chat','/chat/','/chat/profile','/chat/u/teacher_1']) { navigation.rememberChatReturn(path); assert.equal(navigation.pendingChatReturn(),path); navigation.clearChatReturn(); }
  for (const path of ['https://evil.example','//evil.example','/chat/../auth','/chat?next=//evil.example','/chat/u/name#x','/chat/u/name/extra']) { values.set('anordesk-chat-return',path); assert.equal(navigation.pendingChatReturn(),null); }
} finally { delete globalThis.sessionStorage; }
const manifest=JSON.parse(readFileSync(new URL('../public/messenger.webmanifest',import.meta.url),'utf8'));
assert.equal(manifest.id,'/chat');assert.equal(manifest.start_url,'/chat');assert.equal(manifest.display,'standalone');
assert.ok(manifest.icons.every(icon=>readFileSync(new URL('../public'+icon.src.split('?')[0],import.meta.url)).length>0));
const listeners={};
const worker=readFileSync(new URL('../public/messenger-sw.js',import.meta.url),'utf8');
vm.runInNewContext(worker,{self:{location:{origin:'https://anordesk.uz'},addEventListener:(name,handler)=>{listeners[name]=handler;},skipWaiting(){},clients:{claim(){}}},URL,Response,fetch:async()=>{throw new Error('offline');}});
for (const [url,mode] of [['https://anordesk.uz/api/me/','cors'],['https://anordesk.uz/api/messenger/contacts/','cors'],['https://other.example/avatar.png','cors'],['https://anordesk.uz/api/auth/refresh/','navigate']]) {
  let intercepted=false;listeners.fetch({request:{url,mode},respondWith(){intercepted=true;}});assert.equal(intercepted,false,'private requests are never intercepted or cached');
}
let response;listeners.fetch({request:{url:'https://anordesk.uz/chat',mode:'navigate'},respondWith:value=>{response=value;}});
const offline=await response;assert.equal(offline.status,503);assert.equal(offline.headers.get('cache-control'),'no-store');assert.ok((await offline.text()).includes('AnorDesk Messenger'));
console.log('PASS: safe standalone sign-in returns, Android/iOS SMS composer links, install manifest and service worker never caching/intercepting private API requests');
