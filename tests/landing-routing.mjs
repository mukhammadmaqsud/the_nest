import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';

const moduleUrl = source => `data:text/javascript;base64,${Buffer.from(source).toString('base64')}`;
const base = {
  'react': import.meta.resolve('react'),
  'framer-motion': import.meta.resolve('framer-motion'),
  'react/jsx-runtime': import.meta.resolve('react/jsx-runtime'),
  'react-router-dom': import.meta.resolve('react-router-dom'),
  'lucide-react': import.meta.resolve('lucide-react'),
  '@/lib/brandMigration': new URL('../src/lib/brandMigration.ts', import.meta.url).href,
  '@/lib/branding': new URL('../src/lib/branding.ts', import.meta.url).href,
  '@/i18n': new URL('../src/i18n/index.ts', import.meta.url).href,
};
function compile(path, imports = {}) {
  let source = ts.transpileModule(readFileSync(new URL(path, import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText;
  for (const [key, value] of Object.entries({ ...base, ...imports })) source = source.replaceAll(`'${key}'`, JSON.stringify(value)).replaceAll(`"${key}"`, JSON.stringify(value));
  return moduleUrl(source);
}
const logo = compile('../src/components/ui/Logo.tsx');
const landing = compile('../src/modules/landing/LandingPage.tsx', { '@/components/ui/Logo': logo });
const stub = name => moduleUrl(`import {createElement} from ${JSON.stringify(import.meta.resolve('react'))}; export default function Mock({children}) { return createElement('div', {'data-test': ${JSON.stringify(name)}}, children); }`);
const imports = {
  './modules/landing/LandingPage': landing,
  './store/useAuthStore': moduleUrl('export const useAuthStore = () => globalThis.__landingAuth;'),
};
for (const [path, name] of Object.entries({
  './components/BrandMetadata': 'metadata', './components/ui/LoadingScreen': 'loading', './layouts/MainLayout': 'layout', './components/WorkspaceSync': 'sync',
  './modules/auth/AuthPage': 'auth', './modules/dashboard/Dashboard': 'dashboard',
  './modules/norpad/NorPad': 'norpad', './modules/timer/Timer': 'timer',
  './modules/profile/ProfilePage': 'profile', './modules/teacher/TeacherDashboard': 'teacher',
})) imports[path] = stub(name);
const { default: App } = await import(compile('../src/App.tsx', imports));
const render = path => renderToStaticMarkup(createElement(MemoryRouter, { initialEntries: [path] }, createElement(App)));
try {
  for (const state of [
    { isLoading: true, isAuthenticated: false, user: null },
    { isLoading: false, isAuthenticated: false, user: null },
    { isLoading: false, isAuthenticated: true, user: { role: 'STUDENT' } },
  ]) {
    globalThis.__landingAuth = state;
    const html = render('/');
    assert.ok(html.includes('id="landing-main"'), 'root is public even during session restoration');
    assert.ok(!html.includes('data-test="dashboard"'));
    assert.ok(html.includes('href="/auth"'));
    assert.ok(html.includes('id="features"'));
    for (const section of ['home', 'rooms', 'ecosystem', 'about']) {
      assert.ok(html.includes(`id="${section}"`));
    }
    const navigation = html.slice(html.indexOf('<header'), html.indexOf('</header>'));
    for (const label of ['Home', 'Features', 'Rooms', 'Ekotizim']) assert.ok(navigation.includes(`>${label}</a>`));
    for (const target of [...html.matchAll(/href="#([^"]+)"/g)].map(match => match[1])) assert.ok(html.includes(`id="${target}"`), `${target}: navigation target exists`);
    assert.ok(!/roadmap|<ol[ >]/i.test(html), 'public landing does not expose an ordered roadmap');
    assert.ok(!html.includes('Muhammadmaqsud'), 'landing describes the community rather than a solo founder');
  }
  assert.ok(render('/app').includes('data-test="dashboard"'));
  assert.ok(render('/auth').includes('data-test="auth"'));
  globalThis.__landingAuth = { isLoading: false, isAuthenticated: false, user: null };
  assert.ok(!render('/app').includes('data-test="dashboard"'), 'anonymous users cannot render the workspace');
  globalThis.__landingAuth = { isLoading: false, isAuthenticated: true, user: { role: 'TEACHER' } };
  assert.ok(!render('/app').includes('data-test="dashboard"'), 'student dashboard remains role-protected');
  assert.ok(render('/teacher').includes('data-test="teacher"'));
} finally { delete globalThis.__landingAuth; }
console.log('PASS: public landing, auth links, protected /app and teacher routing');
