import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
const source=ts.transpileModule(readFileSync(new URL('../src/lib/api.ts',import.meta.url),'utf8'),{
 compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022},
}).outputText.replaceAll("'@/i18n'",JSON.stringify(new URL('../src/i18n/index.ts',import.meta.url).href));
const {api,setAccessToken}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
const originalFetch=globalThis.fetch,originalNow=Date.now;
let now=Date.now(),calls=0;
Date.now=()=>now;
const reply=(status,body,wait=5)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json','Retry-After':String(wait)}});
try{
 setAccessToken('synthetic-a','alice');
 globalThis.fetch=async()=>{calls++;return reply(429,{detail:'Throttled'});};
 await assert.rejects(api('/messenger/people/?q=first'),e=>e.status===429&&e.retryAfter===5);
 await assert.rejects(api('/messenger/people/?q=second'),e=>e.status===429&&e.retryAfter===5);
 assert.equal(calls,1,'typing a new query cannot bypass the server cooldown');
 globalThis.fetch=async()=>{calls++;return reply(200,{items:[]});};
 await api('/catalog/courses/');
 assert.equal(calls,2,'a directory quota does not block unrelated tools');
 now+=5001;await api('/messenger/people/?q=third');assert.equal(calls,3);

 globalThis.fetch=async()=>{calls++;return reply(429,{code:'rate_limited'},10);};
 await assert.rejects(api('/workspace/revision/'),e=>e.status===429);
 const blocked=calls;
 await assert.rejects(api('/workspace/'),e=>e.status===429);
 await assert.rejects(api('/catalog/courses/'),e=>e.status===429);
 assert.equal(calls,blocked,'early server-wide/account protection stops background HTTP polling too');
 now+=10_001;

 globalThis.fetch=async path=>{calls++;return path.endsWith('/auth/csrf/')?reply(200,{csrfToken:'synthetic-csrf'}):reply(503,{code:'server_busy'},2);};
 await assert.rejects(api('/auth/login/',{method:'POST',body:'{}'}),e=>e.status===503&&e.retryAfter===2);
 const busy=calls;
 await assert.rejects(api('/auth/register/',{method:'POST',body:'{}'}),e=>e.status===503);
 assert.equal(calls,busy,'a busy password worker cannot be hammered by changing forms');
 globalThis.fetch=async()=>{calls++;return reply(200,{enabled:true});};
 await api('/auth/google/config/');assert.equal(calls,busy+1);

 setAccessToken('synthetic-b','bob');
 await api('/workspace/');
 let finish;
 globalThis.fetch=()=>new Promise(resolve=>{finish=resolve;});
 const late=api('/catalog/courses/');const rejected=assert.rejects(late,e=>e.status===429);
 setAccessToken('synthetic-c','carol');finish(reply(429,{code:'rate_limited'},30));await rejected;
 globalThis.fetch=async()=>reply(200,{items:[]});
 await api('/catalog/courses/');
}finally{globalThis.fetch=originalFetch;Date.now=originalNow;}
console.log('PASS: Retry-After, query-independent search cooldown, background polling protection, busy login backoff and late-response account isolation without automatic mutation replay');
