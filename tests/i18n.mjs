import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const catalog = language => JSON.parse(readFileSync(new URL(`../src/i18n/${language}.json`, import.meta.url), 'utf8'));
const uz = catalog('uz');
const en = catalog('en');
assert.deepEqual(Object.keys(uz).sort(), Object.keys(en).sort(), 'every language must cover the same UI');
const placeholders = value => [...value.matchAll(/\{(\w+)\}/g)].map(match => match[1]).sort();
for (const key of Object.keys(uz)) {
  assert.ok(uz[key].trim() && en[key].trim(), `empty translation: ${key}`);
  assert.deepEqual(placeholders(uz[key]), placeholders(en[key]), `lost parameter: ${key}`);
}
const source = readFileSync(new URL('../src/i18n/index.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText
  .replaceAll("'../lib/brandMigration.ts'", JSON.stringify(new URL('../src/lib/brandMigration.ts', import.meta.url).href))
  .replaceAll("'./uz.json'", JSON.stringify(new URL('../src/i18n/uz.json', import.meta.url).href))
  .replaceAll("'./en.json'", JSON.stringify(new URL('../src/i18n/en.json', import.meta.url).href));
for (const language of ['uz', 'en']) {
  globalThis.localStorage = { getItem: () => language };
  const module = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}#${language}`);
  assert.equal(module.language, language);
  assert.equal(module.t('timerPreset', { focus: 15, rest: 3 }), language === 'uz' ? '15 daqiqa o‘qish / 3 daqiqa dam' : '15 min study / 3 min rest');
  assert.equal(module.t('deleteNamedNote', { name: '{name} My notes' }), language === 'uz' ? '«{name} My notes» yozuvini o‘chirish' : 'Delete “{name} My notes”');
  assert.ok(module.formatDate('2026-10-02T12:00:00Z', { month: 'long' }).length > 0);
  if (language === 'uz') {
    assert.equal(module.formatDate('2026-10-24T07:00:00Z', { month: 'long', timeZone: 'Asia/Tashkent' }), 'oktabr');
    assert.equal(module.formatDate('2026-10-24T07:00:00Z', { weekday: 'long', timeZone: 'Asia/Tashkent' }), 'shanba');
    assert.equal(module.formatDate('2026-10-09T07:00:00Z', { day: 'numeric', month: 'short', timeZone: 'Asia/Tashkent' }), '9 okt');
    assert.equal(module.formatDate('2026-10-24T21:00:00Z', { day: 'numeric', month: 'long', timeZone: 'Asia/Tashkent' }), '25 oktabr');
    assert.ok(!/M\d{1,2}/.test(module.formatDate('2026-10-24T07:00:00Z', { dateStyle: 'full' })));
  }
}
delete globalThis.localStorage;
console.log(`PASS: ${Object.keys(uz).length} translations, parameter parity, both languages, unchanged user content and date formatting`);
