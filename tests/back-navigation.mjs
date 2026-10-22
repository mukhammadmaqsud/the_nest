import assert from 'node:assert/strict';
import { BackStack, backStateKey } from '../src/lib/backStack.ts';
const settle = () => new Promise(resolve => setImmediate(resolve));
function harness(session='test') {
  const entries=[{path:'/app/messenger',url:'/app/messenger?keep=1#inbox',state:{returnTo:'safe'}}];
  let index=0, stack;const closed=[];
  const transport={read:()=>({...entries[index],index}),write:(url,state,replace)=>{const next={path:new URL(url,'https://example.com').pathname,url,state};if(replace)entries[index]=next;else{entries.splice(index+1);entries.push(next);index++;}},go:delta=>{queueMicrotask(()=>{assert.ok(index+delta>=0);index+=delta;stack.popped();});}};
  stack=new BackStack(transport,session);
  return {entries,closed,transport,get index(){return index;},get stack(){return stack;},reload(){stack=new BackStack(transport,'new-session');stack.reconcile();},add(id,priority=100,action){return stack.register(id,priority,action??(()=>closed.push(id)));}};
}
{
 const h=harness();h.add('privacy',40);h.add('menu',20);h.add('settings',30);await settle();assert.equal(h.index,3);assert.deepEqual(h.entries[3].state[backStateKey].ids,['menu','settings','privacy']);
 h.transport.go(-1);await settle();assert.deepEqual(h.closed,['privacy']);assert.equal(h.index,2);
 assert.equal(h.stack.back(),true);await settle();assert.deepEqual(h.closed,['privacy','settings']);assert.equal(h.index,1);
 h.stack.back();await settle();assert.equal(h.index,0);assert.equal(h.stack.back(),false);assert.deepEqual(h.entries[0].state,{returnTo:'safe'});
}
{
 const h=harness();const drop=[h.add('menu',20),h.add('settings',30),h.add('privacy',40)];await settle();drop.forEach(fn=>fn());await settle();assert.equal(h.index,0,'closing the whole panel removes all its steps');assert.deepEqual(h.closed,[]);
}
{
 const h=harness();const closeProfile=h.add('profile');await settle();closeProfile();h.add('editor');await settle();assert.equal(h.index,1);assert.equal(h.entries.length,2,'replacing a dialog reuses the history entry');assert.equal(h.entries[1].state.returnTo,'safe');h.stack.back();await settle();assert.deepEqual(h.closed,['editor']);assert.equal(h.index,0);
}
{
 const h=harness();const end=h.add('profile');await settle();h.transport.write('/profile',{},false);end();await settle();assert.equal(h.transport.read().path,'/profile');h.transport.go(-1);await settle();await settle();assert.equal(h.index,0,'Back skips stale dialogs after a normal route navigation');assert.deepEqual(h.closed,[]);
}
{
 const h=harness();h.add('chat',10);h.add('profile');h.add('share');await settle();h.reload();await settle();assert.equal(h.index,0,'reload clears transient history without leaving the base page');
}
{
 const h=harness();let busy=true;h.add('chat',10);h.add('deleting',100,()=>busy?false:h.closed.push('deleting'));await settle();assert.equal(h.stack.back(),true);await settle();assert.equal(h.index,2);h.transport.go(-1);await settle();assert.equal(h.index,2,'Back cannot dismiss an in-flight destructive action');assert.deepEqual(h.closed,[]);busy=false;h.stack.back();await settle();assert.equal(h.index,1);assert.deepEqual(h.closed,['deleting']);
}
{
 const h=harness();h.add('chat',10);h.add('menu',20);h.add('settings',30);await settle();h.transport.go(-2);await settle();assert.deepEqual(h.closed,['settings','menu']);assert.equal(h.index,1,'multi-step browser navigation preserves the remaining chat');
}
{
 const h=harness();h.entries[0].state[backStateKey]={session:'foreign',path:'/app/messenger',ids:Array(100).fill('bad')};h.stack.reconcile();await settle();assert.equal(h.index,0,'malformed history metadata is ignored');
}
{
 const h=harness();h.stack.rendered('/app/messenger');const end=h.add('profile');await settle();h.transport.write('/profile',{},false);end();await settle();assert.equal(h.transport.read().path,'/profile');h.transport.go(-1);await settle();h.stack.rendered('/profile');const at=h.index;h.stack.reconcile();await settle();assert.equal(h.index,at,'a deferred route commit cannot traverse the wrong page history');h.stack.rendered('/app/messenger');await settle();assert.equal(h.index,0);
}
{
 const h=harness();const drop=[h.add('chat',10),h.add('profile')];await settle();const go=h.transport.go;let traversals=0;h.transport.go=delta=>{traversals++;h.stack.popped();go(delta);};drop.forEach(fn=>fn());await settle();assert.equal(h.index,0);assert.equal(traversals,1,'the original popstate must not acknowledge a queued cleanup traversal');
}
console.log('PASS: nested Back/Escape order, atomic closes, replacements, route changes, reload, busy protection, multi-step history and state preservation');
