import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';

const source = readFileSync(new URL('../src/layouts/BottomNav.tsx', import.meta.url), 'utf8');
const logoSource = readFileSync(new URL('../src/components/ui/Logo.tsx', import.meta.url), 'utf8');
const logoCompiled = ts.transpileModule(logoSource, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText
  .replaceAll("'@/lib/branding'", JSON.stringify(new URL('../src/lib/branding.ts', import.meta.url).href))
  .replaceAll('"react/jsx-runtime"', JSON.stringify(import.meta.resolve('react/jsx-runtime')));
const logoUrl = `data:text/javascript;base64,${Buffer.from(logoCompiled).toString('base64')}`;
let compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText;
for (const [key, value] of Object.entries({
  'react/jsx-runtime': import.meta.resolve('react/jsx-runtime'),
  'lucide-react': import.meta.resolve('lucide-react'),
  'react-router-dom': import.meta.resolve('react-router-dom'),
  '@/i18n': new URL('../src/i18n/index.ts', import.meta.url).href,
  '@/components/ui/Logo': logoUrl,
})) compiled = compiled.replaceAll(`'${key}'`, JSON.stringify(value)).replaceAll(`"${key}"`, JSON.stringify(value));
const { default: BottomNav } = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`);
for (const [role, path, destinations] of [
  ['STUDENT', '/app', ['/app', '/norpad', '/timer', '/courses', '/ai-mentor', '/profile']],
  ['STUDENT', '/norpad', ['/app', '/norpad', '/timer', '/courses', '/ai-mentor', '/profile']],
  ['STUDENT', '/timer', ['/app', '/norpad', '/timer', '/courses', '/ai-mentor', '/profile']],
  ['STUDENT', '/courses', ['/app', '/norpad', '/timer', '/courses', '/ai-mentor', '/profile']],
  ['STUDENT', '/ai-mentor', ['/app', '/norpad', '/timer', '/courses', '/ai-mentor', '/profile']],
  ['STUDENT', '/profile', ['/app', '/norpad', '/timer', '/courses', '/ai-mentor', '/profile']],
  ['TEACHER', '/teacher', ['/teacher', '/teacher/students', '/teacher/courses', '/teacher/profile']],
  ['TEACHER', '/teacher/courses', ['/teacher', '/teacher/students', '/teacher/courses', '/teacher/profile']],
]) {
  const html = renderToStaticMarkup(createElement(MemoryRouter, { initialEntries: [path] }, createElement(BottomNav, { role })));
  assert.deepEqual([...html.matchAll(/href="([^"]+)"/g)].map(match => match[1]), destinations);
  assert.equal((html.match(/aria-current="page"/g) ?? []).length, 1, `${path}: exactly one active destination`);
  const active = [...html.matchAll(/<a\b[^>]*>/g)].find(match => match[0].includes('aria-current="page"'))[0];
  assert.ok(active.includes(`href="${path}"`), `${path}: active destination is correct`);
}
console.log('PASS: mobile navigation links, exact home matching and role-specific routing');
