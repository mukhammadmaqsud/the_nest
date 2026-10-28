import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

let code=ts.transpileModule(readFileSync(new URL('../src/lib/appViewport.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
const runtime='data:text/javascript,export const isInstalledApp=()=>globalThis.__appMode;export const watchAppRuntime=listener=>{globalThis.__runtimeListener=listener;return()=>{globalThis.__runtimeListener=null}}';
code=code.replace("'./appRuntime'",JSON.stringify(runtime));
const {installAppViewport,installedViewportContent,webViewport}=await import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`);
const viewport={content:webViewport},root={dataset:{}};
globalThis.document=Object.assign(new EventTarget(),{documentElement:root,querySelector:()=>viewport});
globalThis.window=Object.assign(new EventTarget(),{screen:{width:390,height:844},innerWidth:980,navigator:{maxTouchPoints:5}});
function dispatch(type,extra={}){const event=new Event(type,{cancelable:true});Object.assign(event,extra);document.dispatchEvent(event);return event.defaultPrevented;}
try{
 globalThis.__appMode=false;let stop=installAppViewport();assert.equal(viewport.content,webViewport);
 assert.equal(dispatch('wheel',{ctrlKey:true}),false);assert.equal(dispatch('touchmove',{touches:[{},{}]}),false);
 globalThis.__appMode=true;globalThis.__runtimeListener();assert.equal(root.dataset.appRuntime,'installed');assert.ok(viewport.content.includes('width=390'));assert.ok(viewport.content.includes('user-scalable=no'));
 assert.equal(dispatch('wheel',{ctrlKey:true}),true);assert.equal(dispatch('wheel',{ctrlKey:false}),false);
 assert.equal(dispatch('touchstart',{touches:[{},{}]}),true);assert.equal(dispatch('touchmove',{touches:[{}]}),false);
 assert.equal(dispatch('keydown',{ctrlKey:true,key:'+'}),true);assert.equal(dispatch('keydown',{ctrlKey:true,key:'c'}),false);
 assert.equal(dispatch('gesturestart'),true);
 window.screen={width:844,height:390};window.dispatchEvent(new Event('orientationchange'));assert.ok(viewport.content.includes('width=844'));
 window.screen={width:1440,height:900};assert.ok(installedViewportContent().includes('width=device-width'),'desktop hardware retains its own viewport');
 stop();assert.equal(viewport.content,webViewport);assert.equal(root.dataset.appRuntime,undefined);assert.equal(dispatch('wheel',{ctrlKey:true}),false,'cleanup removes gesture interception');assert.equal(globalThis.__runtimeListener,null);
}finally{delete globalThis.window;delete globalThis.document;delete globalThis.__appMode;delete globalThis.__runtimeListener;}
console.log('PASS: installed-only zoom guards, browser zoom, touch scrolling, text shortcuts, phone viewport with desktop UA, rotation and cleanup');
