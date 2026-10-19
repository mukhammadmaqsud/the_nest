import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { mergeConversation, mergeMessages, websocketUrl, compareIds } from '../src/modules/messenger/protocol.ts';

const text = { id:'9007199254740993', conversationId:'1', senderId:'2', clientId:'one', body:'Private note', sticker:'', createdAt:'2026-10-19T10:00:00Z', deleted:false };
const removed = {...text,body:'',deleted:true};
assert.deepEqual(mergeMessages([removed],[text]),[removed], 'late history/acks cannot resurrect deleted messages');
assert.deepEqual(mergeMessages([text],[text,removed]),[removed]);
assert.deepEqual(mergeMessages([text],[{...text,id:'20',clientId:'old-retry'}],'100'),[text], 'a replay older than the loaded history must not insert a gap');
assert.deepEqual(mergeMessages([{...text,id:'20'}],[{...removed,id:'20'}],'100'),[{...removed,id:'20'}], 'already loaded old messages still accept deletion');
assert.equal(compareIds('9007199254740993','9007199254740992'),1,'IDs retain precision beyond JS safe integers');
const conversation = {id:'1',peer:{id:'2',name:'Peer',username:'peer',role:'STUDENT'},updatedAt:text.createdAt,version:3,pinnedMessage:null,lastMessage:removed,readId:'0',peerReadId:'0',unread:false};
assert.deepEqual(mergeConversation([conversation],{...conversation,version:2,pinnedMessage:text}),[conversation]);
assert.equal(websocketUrl('/ws/messenger/','https://anordesk.uz'),'wss://anordesk.uz/ws/messenger/');
assert.equal(websocketUrl('wss://api.example.com/ws/messenger/','https://anordesk.uz'),'wss://api.example.com/ws/messenger/');
assert.equal(websocketUrl('/ws/messenger/','http://localhost:5173'),'ws://localhost:5173/ws/messenger/');
for(const value of ['ws://api.example.com/ws/messenger/','javascript:alert(1)','wss://api.example.com/ws/messenger/?token=secret','wss://a:b@api.example.com/ws/messenger/','wss://api.example.com/elsewhere']){
 assert.throws(()=>websocketUrl(value,'https://anordesk.uz'));
}
const dataModule=code=>'data:text/javascript;base64,'+Buffer.from(code).toString('base64');
globalThis.__messengerAuth={user:{id:'alice'},accessToken:'memory-token'};
const apiModule=dataModule(`export async function api(path){if(path!='/messenger/config/')throw Error('Chat attempted HTTP data request');return {websocketUrl:'/ws/messenger/'};} export async function restoreSession(){globalThis.__messengerAuth.accessToken='refreshed';}`);
const authModule=dataModule('export const useAuthStore={getState:()=>globalThis.__messengerAuth};');
let source=ts.transpileModule(readFileSync(new URL('../src/modules/messenger/client.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
source=source.replace("'@/lib/api'",JSON.stringify(apiModule)).replace("'@/store/useAuthStore'",JSON.stringify(authModule)).replace("'./protocol'",JSON.stringify(new URL('../src/modules/messenger/protocol.ts',import.meta.url).href));
const {MessengerClient}=await import(dataModule(source));
const originals=Object.fromEntries(['window','document','navigator','WebSocket'].map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)]));
class FakeSocket {
 static OPEN=1;static instances=[];
 readyState=0;frames=[];onopen=null;onmessage=null;onclose=null;onerror=null;
 constructor(url){this.url=url;FakeSocket.instances.push(this);}
 send(frame){this.frames.push(JSON.parse(frame));}
 open(){this.readyState=1;this.onopen?.();}
 receive(frame){this.onmessage?.({data:JSON.stringify(frame)});}
 close(){this.readyState=3;this.onclose?.({code:1000});}
}
for(const [key,value] of Object.entries({window:{location:{origin:'https://anordesk.uz'}},document:{visibilityState:'visible'},navigator:{onLine:true},WebSocket:FakeSocket})) Object.defineProperty(globalThis,key,{value,configurable:true});
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const statuses=[],events=[];let boots=0;
const client=new MessengerClient('alice',status=>statuses.push(status),()=>boots++,event=>events.push(event));
try{
 client.start();await tick();const socket=FakeSocket.instances.at(-1);
 assert.equal(socket.url,'wss://anordesk.uz/ws/messenger/');
 socket.open();assert.deepEqual(socket.frames[0],{action:'authenticate',token:'memory-token'});
 await assert.rejects(client.request('inbox'),error=>error.code==='offline');
 socket.receive({type:'ready',userId:'alice'});assert.equal(boots,1);assert.equal(statuses.at(-1),'connected');
 const inbox=client.request('inbox');const request=socket.frames.at(-1);
 socket.receive({type:'result',id:request.id,conversations:[conversation],next:null});
 assert.equal((await inbox).conversations.length,1);
 const deletion=client.request('delete',{conversationId:'1',messageId:'3'});const deleteId=socket.frames.at(-1).id;
 socket.receive({type:'error',id:deleteId,code:'forbidden'});await assert.rejects(deletion,error=>error.code==='forbidden');
 socket.receive({type:'conversation.updated',conversation,message:removed});assert.equal(events.length,1);
 const waiting=client.request('history',{conversationId:'1'});const rejected=assert.rejects(waiting,error=>error.code==='offline');
 navigator.onLine=false;client.offline();await rejected;assert.equal(statuses.at(-1),'offline');
 navigator.onLine=true;client.wake();await tick();const restored=FakeSocket.instances.at(-1);assert.notEqual(restored,socket);
 restored.open();restored.receive({type:'ready',userId:'alice'});assert.equal(boots,2,'reconnect triggers authoritative history reload');
 globalThis.__messengerAuth={user:{id:'bob'},accessToken:'other-account-token'};
 restored.receive({type:'conversation.updated',conversation,message:text});assert.equal(events.length,1,'old account socket cannot leak events after account switch');
 await assert.rejects(client.request('send',{conversationId:'1'}),error=>error.code==='offline');
}finally{
 client.stop();for(const [key,descriptor] of Object.entries(originals)){if(descriptor)Object.defineProperty(globalThis,key,descriptor);else delete globalThis[key];}delete globalThis.__messengerAuth;
}
console.log('PASS: Messenger URL/TLS checks, tombstones, revisions, precise IDs, socket auth, requests, errors, reconnect and account isolation');
