import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import {getSchema} from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import {NorPadCodeBlock,codeHighlighter,maxHighlightLength} from '../src/modules/norpad/codeBlock.ts';

const url=value=>`data:text/javascript;base64,${Buffer.from(value).toString('base64')}`;
let source=ts.transpileModule(readFileSync(new URL('../src/modules/norpad/extensions.ts',import.meta.url),'utf8'),{
 compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022},
}).outputText;
source=source.replace("'@tiptap/react'",JSON.stringify(new URL('../node_modules/@tiptap/react/dist/index.js',import.meta.url).href))
 .replace("'@/i18n'",JSON.stringify(new URL('../src/i18n/index.ts',import.meta.url).href));
const {TextColor,Details,DetailsSummary,DetailsContent}=await import(url(source));
const schema=getSchema([StarterKit.configure({codeBlock:false}),NorPadCodeBlock,TextColor,Details,DetailsSummary,DetailsContent]);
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
const text=node=>node.value??(node.children??[]).map(text).join('');
const classes=node=>[...(node.properties?.className??[]),...(node.children??[]).flatMap(classes)];
for(const [language,value] of Object.entries({css:'.box_1 { color: red; width: 24px; }',python:'def hello():\n    return "<script>literal source</script>"',javascript:'const message = "Salom"; // qayd',julia:'function square(x)\n    return x^2\nend',json:'{"count": 42}',xml:'<div class="box">Salom</div>'})) {
 const result=codeHighlighter.highlight(language,value);
 assert.equal(text(result),value,'highlighting never changes source text or whitespace');
 assert.ok(classes(result).some(name=>name.startsWith('hljs-')),`${language} has syntax tokens`);
}
assert.ok(classes(codeHighlighter.highlightAuto('.box_1 {')).includes('hljs-selector-class'),'unfinished CSS is colored before full language detection is possible');
const codeOnly={type:'doc',content:[doc.content[1]]};
assert.deepEqual(JSON.parse(JSON.stringify(getSchema([StarterKit]).nodeFromJSON(codeOnly).toJSON())),codeOnly,'older editors retain plain source and its language without needing highlight spans');
const large='x'.repeat(maxHighlightLength+1);
assert.equal(text(codeHighlighter.highlightAuto(large)),large);assert.equal(classes(codeHighlighter.highlightAuto(large)).length,0,'large blocks remain editable plain source without expensive language detection');
console.log('PASS: rich-text schema, code source/language roundtrip, real syntax grammars, unfinished CSS, large-block fallback, closed content, safe color serialization and legacy compatibility');
