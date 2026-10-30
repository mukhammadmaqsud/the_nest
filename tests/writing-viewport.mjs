import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';

const code=ts.transpileModule(readFileSync(new URL('../src/lib/writingViewport.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
const {watchWritingViewport}=await import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`);
const visual=Object.assign(new EventTarget(),{height:844,offsetTop:0,scale:1});
globalThis.window=Object.assign(new EventTarget(),{innerWidth:390,innerHeight:844,visualViewport:visual,matchMedia:()=>({matches:window.innerWidth<768})});
globalThis.document=Object.assign(new EventTarget(),{activeElement:{matches:()=>false}});
let pending=null;
globalThis.requestAnimationFrame=callback=>{pending=callback;return 1;};
globalThis.cancelAnimationFrame=()=>{pending=null;};
const flush=()=>{const callback=pending;pending=null;callback?.();};
const changes=[];
const stop=watchWritingViewport(value=>changes.push(value));
try {
 assert.deepEqual(changes.at(-1),{height:844,top:0,keyboard:false});
 document.activeElement.matches=()=>true;
 Object.assign(visual,{height:480,offsetTop:180});visual.dispatchEvent(new Event('resize'));flush();
 assert.deepEqual(changes.at(-1),{height:480,top:180,keyboard:true},'a visual-only keyboard resize includes browser pan');
 visual.offsetTop=210;visual.dispatchEvent(new Event('scroll'));flush();
 assert.equal(changes.at(-1).top,210,'panning without a resize still follows the visible screen');
 window.innerHeight=480;window.dispatchEvent(new Event('resize'));flush();
 assert.equal(changes.at(-1).keyboard,true,'a keyboard that resizes both viewports still hides navigation');
 document.activeElement.matches=()=>false;document.dispatchEvent(new Event('focusout'));flush();
 assert.equal(changes.at(-1).keyboard,true,'toolbar focus does not reveal navigation over an open keyboard');
 window.innerHeight=844;Object.assign(visual,{height:844,offsetTop:0});visual.dispatchEvent(new Event('resize'));flush();
 assert.deepEqual(changes.at(-1),{height:844,top:0,keyboard:false},'closing the keyboard restores the full editor and navigation');
 document.activeElement.matches=()=>true;window.innerHeight=480;visual.height=480;window.dispatchEvent(new Event('resize'));flush();
 assert.equal(changes.at(-1).keyboard,true,'a fresh layout-resizing keyboard is detected without a prior visual-only resize');
 document.activeElement.matches=()=>false;window.innerHeight=844;visual.height=844;window.dispatchEvent(new Event('resize'));flush();
 Object.assign(visual,{height:400,scale:2});visual.dispatchEvent(new Event('resize'));flush();
 assert.equal(changes.at(-1),null,'pinch zoom is never treated as a keyboard');
 Object.assign(visual,{height:844,scale:1});visual.dispatchEvent(new Event('resize'));flush();
 window.innerWidth=844;window.innerHeight=390;visual.height=390;window.dispatchEvent(new Event('resize'));flush();
 assert.deepEqual(changes.at(-1),{height:390,top:0,keyboard:false},'rotation resets the portrait height baseline');
 const count=changes.length;visual.dispatchEvent(new Event('scroll'));flush();assert.equal(changes.length,count,'unchanged geometry does not render again');
 visual.offsetTop=20;visual.dispatchEvent(new Event('scroll'));stop();flush();assert.equal(changes.length,count,'cleanup cancels queued updates');
 visual.dispatchEvent(new Event('resize'));window.dispatchEvent(new Event('resize'));document.dispatchEvent(new Event('focusin'));flush();assert.equal(changes.length,count);
 window.visualViewport=null;const unsupported=[];watchWritingViewport(v=>unsupported.push(v))();assert.deepEqual(unsupported,[null]);
} finally {
 stop();delete globalThis.window;delete globalThis.document;delete globalThis.requestAnimationFrame;delete globalThis.cancelAnimationFrame;
}
console.log('PASS: keyboard resize and pan, layout-resizing keyboards, toolbar focus, restoration, native zoom, rotation and listener cleanup');
