import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BRAND_NAME, BRAND_MARK_PATHS, BRAND_VIEW_BOX, BRAND_MARK_STROKE, BRAND_FAVICON_URL, faviconSvg, updateBrandMetadata } from '../src/lib/branding.ts';
const icons=[];
const makeIcon=()=>{const attrs=new Map();return {getAttribute:key=>attrs.get(key)??null,setAttribute:(key,value)=>attrs.set(key,value)};};
const themeColor={content:''};
globalThis.document={title:'',querySelector:selector=>selector.startsWith('link')?icons[0]??null:themeColor,createElement:makeIcon,head:{appendChild:el=>icons.push(el)}};
try {
  for(const color of ['#be123c','#3b82f6','#7c3aed','#7cfc00','#f05b9b','#facc15','#f4f4f5']){
    updateBrandMetadata(color,'NorPad');
    assert.equal(document.title,`NorPad · ${BRAND_NAME}`);
    assert.equal(themeColor.content,color,'browser chrome still follows the selected theme');
    assert.equal(icons.length,1,'theme and route changes reuse a single favicon element');
    assert.equal(icons[0].type,'image/svg+xml');
    assert.equal(icons[0].getAttribute('href'),BRAND_FAVICON_URL,'favicon remains the same across themes');
  }
  const svg=faviconSvg();
  assert.equal(readFileSync(new URL('../public/favicon.svg',import.meta.url),'utf8').trim(),svg,'served favicon uses the current shared mark');
  assert.ok(svg.includes(`viewBox="${BRAND_VIEW_BOX}"`));
  assert.ok(svg.includes(`stroke-width="${BRAND_MARK_STROKE}"`));
  assert.ok(svg.includes('stroke="currentColor"'));
  assert.ok(svg.includes('prefers-color-scheme:dark'),'monochrome icon remains visible in light and dark browser tabs');
  assert.ok(!svg.includes('<rect'),'favicon has a transparent background');
  assert.ok(!svg.includes('#be123c'),'favicon has no brand color');
  for(const path of BRAND_MARK_PATHS)assert.ok(svg.includes(`d="${path}"`),'favicon uses the same paths as Logo');
  const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
  assert.ok(html.includes(`href="${BRAND_FAVICON_URL}"`),'pre-render favicon matches the client');
  updateBrandMetadata('#be123c');
  assert.equal(document.title,'AnorDesk');
} finally { delete globalThis.document; }
console.log('PASS: consistent transparent monochrome favicon, shared logo geometry, theme-independent icon, browser color and page titles');
