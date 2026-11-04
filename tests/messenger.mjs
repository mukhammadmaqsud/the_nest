import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { mergeConversation, mergeMessages, replaceHistory, replaceInbox, websocketUrl, compareIds, inboxView, stickerIds, allStickerIds, everydaySticker, everydayStickerCells, conversationStickerCells } from '../src/modules/messenger/protocol.ts';
import { profileConversation } from '../src/modules/messenger/profileConversation.ts';
import { parseAppearance } from '../src/modules/messenger/appearance.ts';

assert.deepEqual([...stickerIds], ['hello', 'okay', 'laugh', 'surprised', 'studying', 'eating', 'calling', 'sleeping', 'celebrate'], 'nine distinct wordless poses replace the retired choices');
for (const retired of ['goodbye', 'thanks', 'sad', 'sorry', 'love', 'deadline', 'stone']) {
 assert.ok(!stickerIds.includes(retired));
 assert.ok(allStickerIds.includes(retired), 'retired messages and pending device outbox IDs remain readable');
}
assert.deepEqual(stickerIds.slice(0,4).map(id=>everydayStickerCells[id]),[0,3,4,5],'existing approved poses retain their atlas coordinates');
assert.deepEqual(stickerIds.slice(4).map(id=>conversationStickerCells[id]),[0,1,2,3,4]);
assert.equal(new Set(allStickerIds).size,27);assert.equal(everydaySticker('__proto__'),false);

const approvedPrivate = { version: 2, canSend: true, requestStatus: 'accepted' };
assert.equal(profileConversation(true, approvedPrivate).label, 'chat.startConversation');
assert.equal(profileConversation(true, approvedPrivate).hint, 'chat.privateConversationHint');
assert.equal(profileConversation(true, { ...approvedPrivate, blocked: true, canSend: false }).hint, 'contacts.messagesRestricted');
assert.equal(profileConversation(true, { ...approvedPrivate, canSend: false }).label, 'chat.openConversation');
assert.equal(profileConversation(true, { version: 1, requestStatus: 'outgoing' }).label, 'chat.requestSent');
assert.equal(profileConversation(true, { version: 1, requestStatus: 'incoming' }).label, 'chat.viewRequest');
assert.equal(profileConversation(true, { version: 0, canSend: false, requestStatus: 'none' }).label, 'chat.requestConversation');
assert.equal(profileConversation(true, null).label, 'chat.openConversation', 'unknown permission must not claim another request is required');
assert.equal(profileConversation(true, null, false).label, 'chat.requestConversation');
assert.equal(profileConversation(false, approvedPrivate).label, 'profile.message');
assert.equal(profileConversation(false, { version: 0, requestStatus: 'none', canSend: false, canRequest: true }).label, 'chat.requestConversation');
assert.equal(profileConversation(false, { version: 1, requestStatus: 'outgoing' }).label, 'chat.requestSent');
assert.deepEqual(parseAppearance('{"fontSize":16,"animations":false}'), { fontSize:16, animations:false });
for (const raw of [null, 'bad json', 'null', '{"fontSize":"999px","animations":"off"}', '{"fontSize":1000}']) assert.deepEqual(parseAppearance(raw), { fontSize:15, animations:true });

assert.equal(inboxView('connecting','loading',0),'loading');
assert.equal(inboxView('connected','loading',0),'loading','a ready socket does not prove the inbox is empty');
assert.equal(inboxView('connected','ready',0),'empty');
assert.equal(inboxView('connected','error',0),'error');
assert.equal(inboxView('offline','ready',0),'offline');
assert.equal(inboxView('unavailable','loading',0),'unavailable');
assert.equal(inboxView('unconfigured','loading',0),'unconfigured');
assert.equal(inboxView('error','loading',0),'unavailable');
assert.equal(inboxView('offline','ready',3),'list','cached conversations remain visible during disconnection');

const text = { id:'9007199254740993', conversationId:'1', senderId:'2', clientId:'one', body:'Private note', sticker:'', createdAt:'2026-10-19T10:00:00Z', deleted:false };
const removed = {...text,body:'',deleted:true};
assert.deepEqual(mergeMessages([removed],[text]),[removed], 'late history/acks cannot resurrect deleted messages');
assert.deepEqual(mergeMessages([text],[text,removed]),[removed]);
const edited={...text,body:'Updated',revision:2,editedAt:'2026-10-20T10:00:00Z'};
assert.deepEqual(replaceHistory([text],[],new Map([[text.id,0]])),[],'authoritative history removes messages deleted while disconnected');
assert.deepEqual(replaceHistory([edited],[text],new Map([[text.id,0]])),[edited],'late snapshots preserve live edits');
assert.deepEqual(replaceHistory([removed],[text],new Map([[text.id,0]])),[removed],'snapshot replacement cannot undo tombstones');
assert.deepEqual(replaceHistory([text],[],new Map()),[text],'new messages received during the request remain visible');
assert.deepEqual(mergeMessages([edited],[{...text,revision:0}]),[edited],'late history cannot undo an edit');
assert.deepEqual(mergeMessages([text],[edited]),[edited]);
assert.deepEqual(mergeMessages([edited],[{...removed,revision:3}]),[{...removed,revision:3}]);
assert.deepEqual(mergeMessages([text],[{...text,id:'20',clientId:'old-retry'}],'100'),[text], 'a replay older than the loaded history must not insert a gap');
assert.deepEqual(mergeMessages([{...text,id:'20'}],[{...removed,id:'20'}],'100'),[{...removed,id:'20'}], 'already loaded old messages still accept deletion');
assert.equal(compareIds('9007199254740993','9007199254740992'),1,'IDs retain precision beyond JS safe integers');
const conversation = {id:'1',peer:{id:'2',name:'Peer',username:'peer',role:'STUDENT'},updatedAt:text.createdAt,version:3,pinnedMessage:null,lastMessage:removed,readId:'0',peerReadId:'0',unread:false};
assert.deepEqual(mergeConversation([conversation],{...conversation,version:2,pinnedMessage:text}),[conversation]);
const liveConversation={...conversation,version:4};
const arrived={...conversation,id:'3',version:1};
const oldSnapshot=new Map([['1',3],['2',3]]);
assert.deepEqual(replaceInbox([liveConversation,{...conversation,id:'2'},arrived],[conversation],oldSnapshot).map(row=>[row.id,row.version]).sort(),[['1',4],['3',1]],'a fresh snapshot removes missed deletes and preserves newer events received in flight');
assert.equal(websocketUrl('/ws/messenger/','https://anordesk.uz'),'wss://anordesk.uz/ws/messenger/');
assert.equal(websocketUrl('wss://api.example.com/ws/messenger/','https://anordesk.uz'),'wss://api.example.com/ws/messenger/');
assert.equal(websocketUrl('/ws/messenger/','http://localhost:5173'),'ws://localhost:5173/ws/messenger/');
for(const value of ['ws://api.example.com/ws/messenger/','javascript:alert(1)','wss://api.example.com/ws/messenger/?token=secret','wss://a:b@api.example.com/ws/messenger/','wss://api.example.com/elsewhere']){
 assert.throws(()=>websocketUrl(value,'https://anordesk.uz'));
}
const dataModule=code=>'data:text/javascript;base64,'+Buffer.from(code).toString('base64');
globalThis.__messengerAuth={user:{id:'alice'},accessToken:'memory-token'};
const friend={id:'42',name:'Saidaxadxon',username:'saidaxadxon',role:'STUDENT'};
globalThis.__messengerDirectoryRequests=[];
globalThis.__messengerReadRequests=[];
globalThis.__messengerSnapshot={inbox:{conversations:[conversation],next:null},history:{conversation,messages:[text],hasMore:false}};
const apiModule=dataModule(`
export class ApiError extends Error {
 constructor(message,status,details){super(message);this.status=status;this.details=details;}
}
export async function api(path,options){
 if(path==='/messenger/action/'){if(globalThis.__messengerCommandFailure)throw new ApiError('Action failed',globalThis.__messengerCommandFailure.status,globalThis.__messengerCommandFailure.details);globalThis.__messengerCommands??=[];globalThis.__messengerCommands.push(JSON.parse(options.body));return globalThis.__messengerSnapshot.history;}
 if(path.startsWith('/messenger/inbox/')||path.startsWith('/messenger/conversations/')){
  globalThis.__messengerReadRequests.push(path);
  if(globalThis.__messengerReadDelay)await globalThis.__messengerReadDelay;
  return path.startsWith('/messenger/inbox/')?globalThis.__messengerSnapshot.inbox:globalThis.__messengerSnapshot.history;
 }
 if(path.startsWith('/messenger/people/?q=')){
  globalThis.__messengerDirectoryRequests.push({path,signal:options?.signal});
  if(globalThis.__messengerDirectoryDelay)await globalThis.__messengerDirectoryDelay;
  return {users:[{id:'42',name:'Saidaxadxon',username:'saidaxadxon',role:'STUDENT'}]};
 }
 if(path!='/messenger/config/')throw Error('Unexpected HTTP chat request');
 if(globalThis.__messengerBrokerFailure)throw new ApiError('Broker unavailable',503,{code:'messenger_broker_unavailable'});
 if(globalThis.__messengerSetupMissing)throw new ApiError('Setup required',503,{code:globalThis.__messengerSetupMissing,missing:['redis']});
 if(globalThis.__messengerConfigFailure)throw Error('Service unavailable');
 return {websocketUrl:'/ws/messenger/'};
}
export async function restoreSession(){globalThis.__messengerAuth.accessToken='refreshed';}
`);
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
 close(code=1000){this.readyState=3;this.onclose?.({code});}
}
for(const [key,value] of Object.entries({window:{location:{origin:'https://anordesk.uz'}},document:{visibilityState:'visible'},navigator:{onLine:true},WebSocket:FakeSocket})) Object.defineProperty(globalThis,key,{value,configurable:true});
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const statuses=[],events=[];let boots=0;
const client=new MessengerClient('alice',status=>statuses.push(status),()=>boots++,event=>events.push(event));
try{
 assert.equal((await client.read('inbox')).conversations.length,1,'cold inbox can load before the live socket is ready');
 assert.equal((await client.open('42',conversation.id)).messages[0].body,text.body,'existing chat history can open without a live socket');
 const cursor={at:text.createdAt,id:'1',pinned:true};
 await client.read('inbox',{before:cursor});
 assert.deepEqual(JSON.parse(new URL(globalThis.__messengerReadRequests.at(-1),'https://anordesk.uz').searchParams.get('before')),cursor);
 globalThis.__messengerCommandFailure={status:404,details:{}};
 await assert.rejects(client.command('send'),error=>error.code==='unavailable','a rolling deployment must keep the queued send retryable while the new route is not live');
 globalThis.__messengerCommandFailure={status:404,details:{code:'not_found'}};
 await assert.rejects(client.command('send'),error=>error.code==='not_found','a real missing conversation is not retried forever');
 delete globalThis.__messengerCommandFailure;
 client.start();await tick();const socket=FakeSocket.instances.at(-1);
 assert.equal(socket.url,'wss://anordesk.uz/ws/messenger/');
 socket.open();assert.deepEqual(socket.frames[0],{action:'authenticate',token:'memory-token',stickerSet:'everyday-v2'});
 await assert.rejects(client.request('inbox'),error=>error.code==='offline');
 const opening=client.open('42');
 const handshakeCount=FakeSocket.instances.length;
 client.wake();client.wake();await tick();
 assert.equal(FakeSocket.instances.length,handshakeCount,'chat click and duplicate focus events must preserve the in-flight handshake');
 socket.receive({type:'ready',userId:'alice'});assert.equal(boots,1);assert.equal(statuses.at(-1),'connected');
 assert.equal((await opening).conversation.id,conversation.id);
 assert.equal(globalThis.__messengerCommands.at(-1).action,'open','opening a chat never waits for a WebSocket handshake');
 const existing=client.open('42',conversation.id);const existingFrame=socket.frames.at(-1);
 assert.equal(existingFrame.action,'history','an existing thread remains accessible when its peer becomes private');
 assert.equal(existingFrame.conversationId,conversation.id);
 socket.receive({type:'result',id:existingFrame.id,conversation,messages:[],hasMore:false});await existing;
 const search=client.search('saidaxadxon');const searchFrame=socket.frames.at(-1);
 assert.equal(searchFrame.action,'search');assert.equal(searchFrame.query,'saidaxadxon');
 socket.receive({type:'result',id:searchFrame.id,users:[friend]});
 assert.deepEqual((await search).users,[friend]);
 assert.equal(globalThis.__messengerDirectoryRequests.length,0,'connected search continues over WebSocket');
 const inbox=client.request('inbox');const request=socket.frames.at(-1);
 socket.receive({type:'result',id:request.id,conversations:[conversation],next:null});
 assert.equal((await inbox).conversations.length,1);
 const historyFallback=client.read('history',{conversationId:'1'});const fallbackFrame=socket.frames.at(-1);
 socket.receive({type:'error',id:fallbackFrame.id,code:'unavailable'});
 assert.equal((await historyFallback).messages[0].body,text.body,'a broker error while reading falls back to the database snapshot');
 const readCount=globalThis.__messengerReadRequests.length;
 const deniedHistory=client.read('history',{conversationId:'99'});const deniedFrame=socket.frames.at(-1);
 socket.receive({type:'error',id:deniedFrame.id,code:'forbidden'});
 await assert.rejects(deniedHistory,error=>error.code==='forbidden');
 assert.equal(globalThis.__messengerReadRequests.length,readCount,'permission failures must not switch transports');
 const deletion=client.request('delete',{conversationId:'1',messageId:'3'});const deleteId=socket.frames.at(-1).id;
 socket.receive({type:'error',id:deleteId,code:'forbidden'});await assert.rejects(deletion,error=>error.code==='forbidden');
 socket.receive({type:'conversation.updated',conversation,message:removed});assert.equal(events.length,1);
 const waiting=client.request('history',{conversationId:'1'});const rejected=assert.rejects(waiting,error=>error.code==='offline');
 navigator.onLine=false;client.offline();await rejected;assert.equal(statuses.at(-1),'offline');
 await assert.rejects(client.read('inbox'),error=>error.code==='offline');
 assert.equal(globalThis.__messengerReadRequests.length,readCount,'offline reads never queue requests');
 await assert.rejects(client.search('saidaxadxon'),error=>error.code==='offline');
 assert.equal(globalThis.__messengerDirectoryRequests.length,0,'offline typing must not queue network requests');
 navigator.onLine=true;client.wake();await tick();const restored=FakeSocket.instances.at(-1);assert.notEqual(restored,socket);
 restored.open();restored.receive({type:'ready',userId:'alice'});assert.equal(boots,2,'reconnect triggers authoritative history reload');
 const beforeSettings=boots;restored.receive({type:'permissions.changed'});assert.equal(boots,beforeSettings+1,'privacy changes reload authoritative inbox and active history');
 globalThis.__messengerAuth={user:{id:'bob'},accessToken:'other-account-token'};
 restored.receive({type:'conversation.updated',conversation,message:text});assert.equal(events.length,1,'old account socket cannot leak events after account switch');
 await assert.rejects(client.request('send',{conversationId:'1'}),error=>error.code==='offline');

 client.stop();
 globalThis.__messengerAuth={user:{id:'alice'},accessToken:'memory-token'};
 const setTimer=globalThis.setTimeout,clearTimer=globalThis.clearTimeout;
 const timers=new Map();let timerId=0;
 globalThis.setTimeout=(callback,delay)=>{const id=++timerId;timers.set(id,{callback,delay});return id;};
 globalThis.clearTimeout=id=>timers.delete(id);
 const recoveryStates=[];
 const recovery=new MessengerClient('alice',status=>recoveryStates.push(status),()=>{},()=>{});
 const nextRetry=async()=>{const [id,timer]=[...timers.entries()].sort((a,b)=>a[1].delay-b[1].delay)[0];timers.delete(id);timer.callback();await tick();};
 try{
  globalThis.__messengerConfigFailure=true;
  recovery.start();await tick();
  assert.deepEqual(recoveryStates,['connecting','unavailable'],'backend failure must not be labelled offline or empty');
  await nextRetry();
  assert.deepEqual(recoveryStates,['connecting','unavailable','unavailable'],'automatic retry must not flash an endless loading state');
  globalThis.__messengerConfigFailure=false;await nextRetry();
  const recovered=FakeSocket.instances.at(-1);recovered.open();recovered.receive({type:'ready',userId:'alice'});
  assert.equal(recoveryStates.at(-1),'connected');
  recovered.close();assert.equal(recoveryStates.at(-1),'unavailable','an online WebSocket failure is not an internet outage');
  recovery.stop();
  for(const code of ['messenger_setup_required','messenger_unavailable']){
   globalThis.__messengerSetupMissing=code;
   const setupStates=[];
   const setupClient=new MessengerClient('alice',status=>setupStates.push(status),()=>{},()=>{});
   try{
    setupClient.start();await tick();
    assert.deepEqual(setupStates,['connecting','unconfigured'],'missing deployment configuration is distinct from a transient error');
    assert.equal(timers.size,0,'missing deployment configuration must not cause endless retries');
    assert.equal((await setupClient.open('42')).conversation.id,conversation.id,'HTTP opens a chat even when live transport is unconfigured');
    assert.equal(timers.size,0,'failed chat intents clean up their connection deadline');
    const abort=new AbortController();
    assert.deepEqual((await setupClient.search('@SAIDAXADXON',abort.signal)).users,[friend],'public users remain discoverable while Messenger is unconfigured');
    assert.equal(globalThis.__messengerDirectoryRequests.at(-1).path,'/messenger/people/?q=%40SAIDAXADXON');
    assert.equal(globalThis.__messengerDirectoryRequests.at(-1).signal,abort.signal,'obsolete HTTP lookups can be aborted');
    delete globalThis.__messengerSetupMissing;
    setupClient.wake();await tick();
    const activated=FakeSocket.instances.at(-1);activated.open();activated.receive({type:'ready',userId:'alice'});
    assert.equal(setupStates.at(-1),'connected','focus can recover after an operator fixes deployment');
   }finally{setupClient.stop();}
  }
  {
   const stopped=new MessengerClient('alice',()=>{},()=>{},()=>{});
   const pendingOpen=stopped.open('42');const rejected=assert.rejects(pendingOpen,error=>error.code==='offline');
   stopped.stop();await rejected;await tick();
   assert.equal(timers.size,0,'leaving Messenger cancels a pending chat intent');
  }
  {
   globalThis.__messengerBrokerFailure=true;
   const failed=new MessengerClient('alice',()=>{},()=>{},()=>{});
   try{
    assert.equal((await failed.open('42')).conversation.id,conversation.id,'a broker outage does not prevent opening a conversation');
    assert.equal((await failed.read('inbox')).conversations.length,1,'old chats remain readable when the broker is unavailable');
   }
   finally{failed.stop();delete globalThis.__messengerBrokerFailure;}
  }
  {
   const authStates=[];
   const authenticating=new MessengerClient('alice',state=>authStates.push(state),()=>{},()=>{});
   authenticating.start();
   await tick();const first=FakeSocket.instances.at(-1);first.open();first.close(4401);
   await tick();await nextRetry();
   const second=FakeSocket.instances.at(-1);assert.notEqual(first,second);second.open();second.close(4401);
   assert.equal(authStates.at(-1),'error','repeated authentication rejection must not refresh forever');
   authenticating.stop();assert.equal(timers.size,0);
  }
  let releaseSnapshot;
  globalThis.__messengerReadDelay=new Promise(resolve=>{releaseSnapshot=resolve;});
  const oldAccount=new MessengerClient('alice',()=>{},()=>{},()=>{});
  const oldHistory=oldAccount.read('history',{conversationId:'1'});
  const rejectedHistory=assert.rejects(oldHistory,error=>error.code==='offline');
  globalThis.__messengerAuth={user:{id:'bob'},accessToken:'other-account-token'};
  releaseSnapshot();await rejectedHistory;oldAccount.stop();delete globalThis.__messengerReadDelay;
  globalThis.__messengerAuth={user:{id:'alice'},accessToken:'memory-token'};
  let release;
  globalThis.__messengerDirectoryDelay=new Promise(resolve=>{release=resolve;});
  const detached=new MessengerClient('alice',()=>{},()=>{},()=>{});
  const delayed=detached.search('saidaxadxon');
  const isolated=assert.rejects(delayed,error=>error.code==='offline');
  globalThis.__messengerAuth={user:{id:'bob'},accessToken:'other-account-token'};
  release();await isolated;
  detached.stop();
 }finally{
  recovery.stop();globalThis.setTimeout=setTimer;globalThis.clearTimeout=clearTimer;delete globalThis.__messengerConfigFailure;delete globalThis.__messengerSetupMissing;delete globalThis.__messengerBrokerFailure;
 }
}finally{
 client.stop();for(const [key,descriptor] of Object.entries(originals)){if(descriptor)Object.defineProperty(globalThis,key,descriptor);else delete globalThis[key];}delete globalThis.__messengerAuth;delete globalThis.__messengerDirectoryRequests;delete globalThis.__messengerDirectoryDelay;delete globalThis.__messengerReadRequests;delete globalThis.__messengerSnapshot;delete globalThis.__messengerReadDelay;
}
console.log('PASS: Messenger URL/TLS checks, tombstones, revisions, precise IDs, socket auth, requests, errors, reconnect, account isolation and truthful inbox/loading/error states');
