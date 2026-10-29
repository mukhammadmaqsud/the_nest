import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import vm from 'node:vm';

const storage=new Map();
Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:key=>storage.get(key)??null,setItem:(key,value)=>storage.set(key,value),removeItem:key=>storage.delete(key)}});
const sound={contexts:0,resumes:0,starts:0,frequencies:[]};
class FakeContext {
 state='suspended';currentTime=0;destination={};
 constructor(){sound.contexts++;sound.lastContext=this;}
 async resume(){this.state='running';sound.resumes++;}
 createOscillator(){return{frequency:{set value(value){sound.frequencies.push(value);}},connect(){},disconnect(){},start(){sound.starts++;},stop(){}};}
 createGain(){return{gain:{setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){},disconnect(){}};}
}
const native=[];let permissionCalls=0,queue=Promise.resolve(),desktopClosed=0,workerClosed=0,queriedTag=null;
class FakeNotification {
 static permission='default';
 static async requestPermission(){permissionCalls++;this.permission='granted';return this.permission;}
 constructor(title,options){native.push({title,options,transport:'desktop'});}
 close(){desktopClosed++;}
}
const registration={active:{},async showNotification(title,options){native.push({title,options,transport:'worker'});},async getNotifications({tag}){queriedTag=tag;return[{close(){workerClosed++;}}];}};
Object.defineProperty(globalThis,'window',{configurable:true,value:{AudioContext:FakeContext,Notification:FakeNotification,isSecureContext:true,addEventListener(){},removeEventListener(){},focus(){},dispatchEvent(){}}});
Object.defineProperty(globalThis,'Notification',{configurable:true,value:FakeNotification});
Object.defineProperty(globalThis,'navigator',{configurable:true,value:{locks:{request:(_key,fn)=>queue=queue.then(fn,fn)},serviceWorker:{getRegistration:async()=>registration}}});
Object.defineProperty(globalThis,'document',{configurable:true,value:{visibilityState:'visible',hasFocus:()=>true}});
const source=ts.transpileModule(readFileSync(new URL('../src/modules/timer/alerts.ts',import.meta.url),'utf8'),{
 compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022},
}).outputText.replaceAll("'@/i18n'",JSON.stringify(new URL('../src/i18n/index.ts',import.meta.url).href));
const alerts=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
const {prepareTimerSound,deliverTimerCompletion,enableTimerNotifications,timerAlerts,notificationPermission}=alerts;
const make=(id,mode='pomodoro')=>({id,mode,nextMode:mode==='pomodoro'?'shortBreak':'pomodoro',deadline:Date.now()});
assert.equal(sound.contexts,0,'do not create sound contexts or ask for permissions during page load');
assert.equal(permissionCalls,0);
const focus=make('focus-1');
await deliverTimerCompletion(focus,'alice');
assert.equal(sound.starts,0,'a silent tab must not steal the completion claim');
await prepareTimerSound();
assert.equal(sound.contexts,1);assert.equal(sound.resumes,1);
await deliverTimerCompletion(focus,'alice');
assert.equal(sound.starts,6,'foreground completion produces a finite audible chime');
assert.equal(native.length,0);assert.equal(permissionCalls,0,'completion itself must never prompt for permission');
// Repeating alarms are bounded and stop immediately on acknowledgement.
alerts.stopTimerSound();
const originalInterval=globalThis.setInterval,originalClear=globalThis.clearInterval,originalNow=Date.now;
const intervals=new Map();let intervalId=0,now=Date.now(),validAlarm=true;
globalThis.setInterval=(callback,delay)=>{assert.equal(delay,4000);const id=++intervalId;intervals.set(id,callback);return id;};
globalThis.clearInterval=id=>intervals.delete(id);Date.now=()=>now;
try {
 const before=sound.starts;assert.equal(alerts.startTimerAlarm(()=>validAlarm),true);assert.equal(sound.starts,before+6);
 now+=4000;[...intervals.values()][0]();assert.equal(sound.starts,before+12,'the alarm rings again without another completion event');
 alerts.stopTimerSound();assert.equal(intervals.size,0,'acknowledgement cancels the next chime');
 alerts.startTimerAlarm(()=>validAlarm);validAlarm=false;[...intervals.values()][0]();assert.equal(intervals.size,0,'switching account or starting the next session stops the alarm');
 validAlarm=true;alerts.startTimerAlarm(()=>validAlarm);now+=60000;[...intervals.values()][0]();assert.equal(intervals.size,0,'an unattended alarm is bounded to one minute');
} finally {alerts.stopTimerSound();globalThis.setInterval=originalInterval;globalThis.clearInterval=originalClear;Date.now=originalNow;}
await enableTimerNotifications();assert.equal(permissionCalls,1);
await deliverTimerCompletion(make('focus-2'),'alice');
assert.equal(native.length,1,'system notification must also be shown with the app focused');
assert.equal(native[0].transport,'worker','Android notifications use ServiceWorkerRegistration.showNotification');
assert.equal(native[0].options.requireInteraction,true);
assert.equal(native[0].options.data.kind,'timer');
assert.ok(native[0].title.includes('O‘qish'));
await alerts.closeTimerNotification('alice','focus-2');
assert.equal(queriedTag,native[0].options.tag,'acknowledgement closes only this account and completion notification');
assert.equal(workerClosed,1);
// A tab with shared notification permission but no unlocked audio must not
// steal the delivery receipt from an already armed window.
const silentTab=await import('data:text/javascript;base64,'+Buffer.from(source+'\n// independent silent tab').toString('base64'));
const preferred=make('prefer-audible');const beforePreferred=sound.starts,noticesBeforePreferred=native.length;
await Promise.all([silentTab.deliverTimerCompletion(preferred,'alice'),deliverTimerCompletion(preferred,'alice')]);
assert.equal(sound.starts,beforePreferred+6);assert.equal(native.length,noticesBeforePreferred+1);
const starts=sound.starts;
const event=make('deduplicated');
await Promise.all([deliverTimerCompletion(event,'alice'),deliverTimerCompletion(event,'alice'),deliverTimerCompletion(event,'alice')]);
assert.equal(sound.starts,starts+6,'parallel completions and repeated ticks only ring once');
assert.equal(native.length,noticesBeforePreferred+2);
assert.ok([...storage.values()].every(value=>!value.includes('task')&&!value.includes('accessToken')));
for(const mode of ['shortBreak','longBreak'])await deliverTimerCompletion(make(mode,mode),'alice');
assert.ok(native.slice(-2).every(item=>item.title.includes('Dam olish')),'both break types notify');
document.visibilityState='hidden';document.hasFocus=()=>false;
const backgroundCount=native.length;await deliverTimerCompletion(make('background'),'alice');assert.equal(native.length,backgroundCount+1);
document.visibilityState='visible';document.hasFocus=()=>true;
// A background browser may never resolve AudioContext.resume(). Native
// notifications must remain independent of this promise.
const context=sound.lastContext,resume=context.resume;context.state='suspended';context.resume=()=>new Promise(()=>{});
let notificationDeadline;
const beforeSuspended=native.length;
try {
 await Promise.race([deliverTimerCompletion(make('suspended-audio'),'alice'),new Promise((_,reject)=>{notificationDeadline=setTimeout(()=>reject(Error('suspended audio blocked notification')),1500);})]);
 assert.equal(native.length,beforeSuspended+1);
 assert.equal(native.at(-1).options.silent,false,'OS sound is available when the browser cannot play');
} finally {clearTimeout(notificationDeadline);context.resume=resume;context.state='running';}
timerAlerts.update({sound:false});
const muted=sound.starts;await deliverTimerCompletion(make('muted'),'alice');
assert.equal(sound.starts,muted);assert.equal(native.at(-1).options.silent,true);
const previous=native.length;FakeNotification.permission='denied';
await deliverTimerCompletion(make('denied'),'alice');assert.equal(native.length,previous);
await enableTimerNotifications();assert.equal(permissionCalls,1,'denied permission is explained, never repeatedly prompted');
assert.equal(notificationPermission(),'denied');
FakeNotification.permission='granted';
await deliverTimerCompletion({...make('old'),deadline:Date.now()-121000},'alice');
assert.equal(native.length,previous,'hours-old alarms do not ring on reopening');
await deliverTimerCompletion(make('changed-account'),'alice',()=>false);assert.equal(native.length,previous);
const cancelled=make('cancelled-during-lock');let valid=true;
navigator.locks.request=async(_key,fn)=>{valid=false;return fn();};
await deliverTimerCompletion(cancelled,'alice',()=>valid);assert.equal(native.length,previous);
navigator.locks.request=async()=>{throw new Error('browser policy');};
await deliverTimerCompletion(make('restricted-locks'),'alice');assert.equal(native.length,previous+1,'restricted Web Locks still give a fallback alert');
navigator.serviceWorker.getRegistration=async()=>undefined;
await deliverTimerCompletion(make('desktop-fallback'),'alice');assert.equal(native.at(-1).transport,'desktop');
await alerts.closeTimerNotification('alice','desktop-fallback');assert.equal(desktopClosed,1);
timerAlerts.update({notifications:false});
const disabled=native.length;await deliverTimerCompletion(make('notifications-off'),'alice');assert.equal(native.length,disabled);

// Notification click routing is fixed and cannot navigate to payload-provided URLs.
const listeners={};let focused=0,posted=null,opened=null,closed=0;
const client={url:'https://anordesk.uz/app/norpad',focus:async()=>{focused++;},postMessage:value=>posted=value};
const self={location:{origin:'https://anordesk.uz'},addEventListener:(name,fn)=>listeners[name]=fn,
 clients:{matchAll:async()=>[client],openWindow:async path=>{opened=path;}}};
vm.runInNewContext(readFileSync(new URL('../public/app-sw.js',import.meta.url),'utf8'),{self,URL,Response});
async function click(data){let pending;listeners.notificationclick({notification:{data,close:()=>closed++},waitUntil:promise=>pending=promise});await pending;}
await click({kind:'timer',url:'https://evil.example'});
assert.equal(focused,1);assert.equal(posted.type,'ANORDESK_TIMER_OPEN');assert.equal(opened,null);
self.clients.matchAll=async()=>[];await click({kind:'timer'});assert.equal(opened,'/app/timer');
await click({kind:'unrelated'});assert.equal(closed,2);
console.log('PASS: focus/short/long break sounds, focused and background native notification path, Android worker transport, permission/mute handling, deduplication, account races, stale alarms and safe Timer click routing');
