import assert from 'node:assert/strict';
import { BRAND_NAME, BRAND_MARK_PATHS, faviconSvg, updateBrandMetadata } from '../src/lib/branding.ts';
const icons=[];
const makeIcon=()=>{const attrs=new Map();return {getAttribute:key=>attrs.get(key)??null,setAttribute:(key,value)=>attrs.set(key,value)};};
const themeColor={content:''};
globalThis.document={title:'',querySelector:selector=>selector.startsWith('link')?icons[0]??null:themeColor,createElement:makeIcon,head:{appendChild:el=>icons.push(el)}};
for(const [color,ink] of [['#be123c','#ffffff'],['#3b82f6','#09090b'],['#7c3aed','#ffffff'],['#7cfc00','#09090b'],['#0ea5e9','#09090b'],['#f05b9b','#09090b'],['#facc15','#09090b'],['#f4f4f5','#09090b']]){
 updateBrandMetadata(color,ink,'NorPad');
 assert.equal(document.title,`NorPad · ${BRAND_NAME}`);
 assert.equal(themeColor.content,color);
 assert.equal(icons.length,1,'theme and route changes reuse a single favicon element');
 assert.equal(icons[0].type,'image/svg+xml');
 const uri=icons[0].getAttribute('href');
 assert.ok(uri.startsWith('data:image/svg+xml,'));
 const svg=decodeURIComponent(uri.slice(uri.indexOf(',')+1));
 assert.ok(svg.includes(`fill="${color}"`)); assert.ok(svg.includes(`stroke="${ink}"`));
 for(const path of BRAND_MARK_PATHS)assert.ok(svg.includes(`d="${path}"`),'favicon uses the same mark as the logo');
}
updateBrandMetadata('#be123c','#ffffff');assert.equal(document.title,'AnorDesk','public homepage title uses the brand');
assert.ok(!faviconSvg('" onload="alert(1)','#fff').includes('onload'),'untrusted color strings never enter SVG markup');
delete globalThis.document;
console.log('PASS: all themed inline SVG favicons, shared logo paths, page branding, single icon element and safe color encoding');
