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
imports['@/lib/useBackLayer'] = compile('../src/lib/useBackLayer.ts');
imports['@/lib/navigationGuard'] = compile('../src/lib/navigationGuard.ts');
imports['@/components/ui/Modal'] = compile('../src/components/ui/Modal.tsx');
imports['@/components/ui/RuddyIcon'] = compile('../src/components/ui/RuddyIcon.tsx');
imports['@/lib/workspaceNavigation'] = compile('../src/lib/workspaceNavigation.ts');
imports['@/lib/siteFlags'] = `data:text/javascript,export const useBuildNotice = () => false;`;
const authStub = `data:text/javascript,export const useAuthStore = select => select(globalThis.__navAuth);`;
const { default: BottomNav } = await import(compile('../src/layouts/BottomNav.tsx'));
const { default: Sidebar } = await import(compile('../src/layouts/Sidebar.tsx', {
  '@/components/ui/Logo': compile('../src/components/ui/Logo.tsx'),
  '@/modules/profile/ProfileAvatar': compile('../src/modules/profile/ProfileAvatar.tsx'),
  '@/modules/profile/AccountActions': compile('../src/modules/profile/AccountActions.tsx', {
    '@/store/useAuthStore': authStub,
    '@/lib/workspaceFlush': `data:text/javascript,export async function flushWorkspace(){}`,
  }),
  '@/store/useAuthStore': authStub,
}));
const studentRoutes = ['/app', '/app/norpad', '/app/timer', '/app/workspace', '/app/messenger', '/app/marketplace', '/app/ruddy'];
const teacherRoutes = ['/teacher', '/teacher/students', '/teacher/courses', '/teacher/messenger'];
for (const [role, path] of [
  ...[...studentRoutes, '/profile'].map(path => ['STUDENT', path]),
  ...[...teacherRoutes, '/teacher/profile'].map(path => ['TEACHER', path]),
]) {
  const destinations = role === 'STUDENT' ? studentRoutes.slice(0, 4) : [...teacherRoutes, '/teacher/profile'];
  const html = renderToStaticMarkup(createElement(MemoryRouter, { initialEntries: [path] }, createElement(BottomNav, { role })));
  const bar = html.slice(0, html.indexOf('</nav>') + 6);
  assert.deepEqual([...bar.matchAll(/href="([^"]+)"/g)].map(match => match[1]), destinations);
  const homeLink = html.match(/<a\b[^>]*>[\s\S]*?<\/a>/)[0];
  assert.ok(homeLink.includes('lucide-house'), 'home navigation uses a house icon');
  globalThis.__navAuth = { user: { name: 'Member', role, profile: { avatar: null } } };
  const sidebar = renderToStaticMarkup(createElement(MemoryRouter, { initialEntries: [path] }, createElement(Sidebar, { activeModule: role === 'TEACHER' ? 'teacher-dashboard' : 'dashboard', collapsed: false, onNavigate() {}, onToggle() {} })));
  const sidebarHome = sidebar.split('<nav')[1].match(/<button\b[^>]*>[\s\S]*?<\/button>/)[0];
  assert.ok(sidebar.includes('aria-label="Hisobdan chiqish"'), 'desktop account row has a sign-out button');
  assert.ok(sidebarHome.includes('lucide-house'), 'desktop uses the same home icon');
  const glyph = html => [...html.matchAll(/<path d="([^"]+)"/g)].map(match => match[1]);
  assert.deepEqual(glyph(homeLink), glyph(sidebarHome), 'desktop and mobile home icon paths match');
  const desktopNav = sidebar.split('<nav')[1].split('</nav>')[0];
  assert.ok(desktopNav.includes('Messenger'), 'Messenger is available in desktop navigation');
  const mobileLabels = [...bar.matchAll(/<a\b[^>]*aria-label="([^"]+)"/g)].map(match => match[1]);
  const desktopLabels = [...desktopNav.matchAll(/<button\b[^>]*aria-label="([^"]+)"/g)].map(match => match[1]);
  assert.deepEqual(role === 'STUDENT' ? mobileLabels : mobileLabels.slice(0, -1), role === 'STUDENT' ? desktopLabels.slice(0, 4) : desktopLabels, 'quick access labels share the desktop definition');
  if (role === 'STUDENT') {
    assert.ok(homeLink.includes('Bosh sahifa'));
    assert.deepEqual(desktopLabels, ['Bosh sahifa', 'NorPad', 'Timer', 'Workspace', 'Messenger', 'Marketplace', 'RuddyAI'], 'tools include Ruby without displacing mobile quick access');
    assert.ok(!desktopNav.includes('Guruhlar'), 'classes live inside Workspace, not a separate menu item');
    assert.ok(html.includes('aria-haspopup="dialog"'), 'remaining pages are reachable through the mobile menu');
    const overflow = html.slice(bar.length);
    assert.deepEqual([...overflow.matchAll(/href="([^"]+)"/g)].map(match => match[1]), ['/app/messenger', '/app/marketplace', '/app/ruddy', '/profile'], 'the mobile menu opens the remaining student tools and profile');
    assert.ok(overflow.includes('popover="auto"'), 'overflow is a light-dismiss popover');
    assert.ok(!desktopNav.includes('Kutilmoqda'), 'student tools have no stale upcoming badges');
    assert.ok(desktopNav.includes('RuddyAI') && !desktopNav.includes('Kurslar'), 'Ruby has its own destination; personal course content stays in Workspace');
  }

  const activeCount = (bar.match(/aria-current="page"/g) ?? []).length;
  assert.equal(activeCount, destinations.includes(path) ? 1 : 0, `${path}: Home must not remain active on a nested page`);
  if (activeCount) {
    const active = [...bar.matchAll(/<a\b[^>]*>/g)].find(match => match[0].includes('aria-current="page"'))[0];
    assert.ok(active.includes(`href="${path}"`), `${path}: active destination is correct`);
  }
}
delete globalThis.__navAuth;
for (const path of ['/profile', '/profile?view=settings']) {
  const html = renderToStaticMarkup(createElement(MemoryRouter, { initialEntries: [path] }, createElement(BottomNav, { role: 'STUDENT' })));
  const active = [...html.matchAll(/<a\b[^>]*aria-current="page"[^>]*>/g)].map(match => match[0]);
  assert.equal(active.length, 1, 'profile remains selected on profile and settings view');
  assert.ok(active[0].includes('href="/profile"'));
}
for(const role of ['STUDENT','TEACHER']){
 const html=renderToStaticMarkup(createElement(MemoryRouter,null,createElement(BottomNav,{role,hasUnread:true})));
 assert.equal((html.match(/class="chat-unread-dot"/g)??[]).length,role==='STUDENT'?2:1,'unread dots appear on Messenger and the student overflow toggle');
}
console.log('PASS: matching desktop/mobile home icons, navigation destinations, active states and role-specific routing');
