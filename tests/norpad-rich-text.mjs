import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import {getSchema} from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';

const url=value=>`data:text/javascript;base64,${Buffer.from(value).toString('base64')}`;
let source=ts.transpileModule(readFileSync(new URL('../src/modules/norpad/extensions.ts',import.meta.url),'utf8'),{
 compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022},
}).outputText;
source=source.replace("'@tiptap/react'",JSON.stringify(new URL('../node_modules/@tiptap/react/dist/index.js',import.meta.url).href))
 .replace("'@/i18n'",JSON.stringify(new URL('../src/i18n/index.ts',import.meta.url).href));
const {TextColor,Details,DetailsSummary,DetailsContent}=await import(url(source));
const schema=getSchema([StarterKit,TextColor,Details,DetailsSummary,DetailsContent]);
const doc={type:'doc',content:[
 {type:'paragraph',content:[{type:'text',text:'O‘qish va kod',marks:[{type:'bold'},{type:'textColor',attrs:{color:'#60a5fa'}}]}]},
 {type:'codeBlock',attrs:{language:'python'},content:[{type:'text',text:'def hello():\n    return "<script>literal source</script>"'}]},
 {type:'details',attrs:{open:false},content:[{type:'detailsSummary',content:[{type:'text',text:'Izoh'}]},
  {type:'detailsContent',content:[{type:'paragraph',content:[{type:'text',text:'This folded text must survive.'}]}]}]},
]};
const restored=schema.nodeFromJSON(doc);restored.check();
assert.deepEqual(JSON.parse(JSON.stringify(restored.toJSON())),doc,'colors, indentation, language and closed content roundtrip without data loss');
assert.ok(restored.textContent.includes('This folded text must survive.'));
assert.throws(()=>getSchema([StarterKit]).nodeFromJSON(doc),error=>error instanceof RangeError && /textColor|details/.test(error.message),'older editors require the server compatibility adapter');
const render=TextColor.config.renderHTML;
assert.equal(render({HTMLAttributes:{color:'#60a5fa'}})[1].style,'color:#60a5fa');
for(const value of ['url(javascript:alert(1))','red;position:fixed','<script>','var(--unknown)']) {
 assert.deepEqual(render({HTMLAttributes:{color:value}})[1],{},'arbitrary stored attributes never become inline CSS');
}
console.log('PASS: rich-text schema roundtrip, closed content retention, literal indented code, safe color serialization and explicit legacy-editor incompatibility');
