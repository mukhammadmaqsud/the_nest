import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';

const imports = {
  'react': import.meta.resolve('react'),
  'react/jsx-runtime': import.meta.resolve('react/jsx-runtime'),
  'lucide-react': import.meta.resolve('lucide-react'),
  'react-router-dom': import.meta.resolve('react-router-dom'),
  '@/i18n': new URL('../src/i18n/index.ts', import.meta.url).href,
  '@/lib/branding': new URL('../src/lib/branding.ts', import.meta.url).href,
};
function compile(path, extra = {}) {
  let code = ts.transpileModule(readFileSync(new URL(path, import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText;
  for (const [key, value] of Object.entries({ ...imports, ...extra })) code = code.replaceAll(`'${key}'`, JSON.stringify(value)).replaceAll(`"${key}"`, JSON.stringify(value));
  return `data:text/javascript;base64,${Buffer.from(code).toString('base64')}`;
}
imports['@/lib/workspaceNavigation'] = compile('../src/lib/workspaceNavigation.ts');
const { default: BottomNav } = await import(compile('../src/layouts/BottomNav.tsx'));
const { default: Sidebar } = await import(compile('../src/layouts/Sidebar.tsx', {
  '@/components/ui/Logo': compile('../src/components/ui/Logo.tsx'),
  '@/store/useAuthStore': `data:text/javascript,export const useAuthStore = select => select(globalThis.__navAuth);`,
}));
for (const [role, path, destinations] of [
  ['STUDENT', '/app', ['/app', '/norpad', '/timer', '/messenger', '/profile']],
  ['STUDENT', '/norpad', ['/app', '/norpad', '/timer', '/messenger', '/profile']],
  ['STUDENT', '/timer', ['/app', '/norpad', '/timer', '/messenger', '/profile']],
  ['STUDENT', '/messenger', ['/app', '/norpad', '/timer', '/messenger', '/profile']],
  ['STUDENT', '/profile', ['/app', '/norpad', '/timer', '/messenger', '/profile']],
  ['TEACHER', '/teacher', ['/teacher', '/teacher/students', '/teacher/courses', '/teacher/messenger', '/teacher/profile']],
  ['TEACHER', '/teacher/students', ['/teacher', '/teacher/students', '/teacher/courses', '/teacher/messenger', '/teacher/profile']],
  ['TEACHER', '/teacher/courses', ['/teacher', '/teacher/students', '/teacher/courses', '/teacher/messenger', '/teacher/profile']],
  ['TEACHER', '/teacher/messenger', ['/teacher', '/teacher/students', '/teacher/courses', '/teacher/messenger', '/teacher/profile']],
]) {
  const html = renderToStaticMarkup(createElement(MemoryRouter, { initialEntries: [path] }, createElement(BottomNav, { role })));
  assert.deepEqual([...html.matchAll(/href="([^"]+)"/g)].map(match => match[1]), destinations);
  const homeLink = html.match(/<a\b[^>]*>[\s\S]*?<\/a>/)[0];
  assert.ok(homeLink.includes('lucide-house'), 'home navigation uses a house icon');
  globalThis.__navAuth = { user: { name: 'Member', role, profile: { avatar: null } } };
  const sidebar = renderToStaticMarkup(createElement(MemoryRouter, { initialEntries: [path] }, createElement(Sidebar, { activeModule: role === 'TEACHER' ? 'teacher-dashboard' : 'dashboard', collapsed: false, onNavigate() {}, onToggle() {} })));
  const sidebarHome = sidebar.split('<nav')[1].match(/<button\b[^>]*>[\s\S]*?<\/button>/)[0];
  assert.ok(sidebarHome.includes('lucide-house'), 'desktop uses the same home icon');
  const glyph = html => [...html.matchAll(/<path d="([^"]+)"/g)].map(match => match[1]);
  assert.deepEqual(glyph(homeLink), glyph(sidebarHome), 'desktop and mobile home icon paths match');
  const desktopNav = sidebar.split('<nav')[1].split('</nav>')[0];
  assert.ok(desktopNav.includes('Messenger'), 'Messenger is available in desktop navigation');
  const mobileLabels = [...html.matchAll(/<a\b[^>]*aria-label="([^"]+)"/g)].map(match => match[1]);
  const desktopLabels = [...desktopNav.matchAll(/<button\b[^>]*aria-label="([^"]+)"/g)].map(match => match[1]);
  assert.deepEqual(mobileLabels.slice(0, -1), desktopLabels, 'desktop and mobile labels have a shared definition');
  if (role === 'STUDENT') {
    assert.ok(homeLink.includes('Workspace'));
    assert.ok(!desktopNav.includes('Kutilmoqda'), 'student tools have no stale upcoming badges');
    assert.ok(!desktopNav.includes('AI') && !desktopNav.includes('Kurslar'), 'personal content belongs in Workspace');
  }

  assert.equal((html.match(/aria-current="page"/g) ?? []).length, 1, `${path}: exactly one active destination`);
  const active = [...html.matchAll(/<a\b[^>]*>/g)].find(match => match[0].includes('aria-current="page"'))[0];
  assert.ok(active.includes(`href="${path}"`), `${path}: active destination is correct`);
}
delete globalThis.__navAuth;
console.log('PASS: matching desktop/mobile home icons, navigation destinations, active states and role-specific routing');
