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
  '@/lib/useInstalledApp': `data:text/javascript,export const useInstalledApp=()=>globalThis.__landingInstalled??false;`,
  '@/lib/useAppInstall': `data:text/javascript,export const useAppInstall=()=>({canInstall:false,installed:false,installing:false,install:async()=>{}});`,
  '@/lib/brandMigration': new URL('../src/lib/brandMigration.ts', import.meta.url).href,
  '@/lib/branding': new URL('../src/lib/branding.ts', import.meta.url).href,
  '@/i18n': new URL('../src/i18n/index.ts', import.meta.url).href,
};
function compile(path, imports = {}) {
  let source = ts.transpileModule(readFileSync(new URL(path, import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText;
  source = source.replace(/import ['"][^'"]+\.css['"];?/g, '');
  for (const [key, value] of Object.entries({ ...base, ...imports })) source = source.replaceAll(`'${key}'`, JSON.stringify(value)).replaceAll(`"${key}"`, JSON.stringify(value));
  return moduleUrl(source);
}
const logo = compile('../src/components/ui/Logo.tsx');
base['@/components/ui/RuddyIcon'] = compile('../src/components/ui/RuddyIcon.tsx');
base['@/lib/workspaceNavigation'] = compile('../src/lib/workspaceNavigation.ts');
base['@/lib/useBackLayer'] = compile('../src/lib/useBackLayer.ts');
const motionParts = compile('../src/modules/landing/LandingMotion.tsx');
const toolData = compile('../src/modules/landing/landingTools.ts');
const toolCards = compile('../src/modules/landing/ToolCards.tsx', { './LandingMotion': motionParts, './landingTools': toolData });
const landing = compile('../src/modules/landing/LandingPage.tsx', {
  './LandingHero': compile('../src/modules/landing/LandingHero.tsx'),
  './ToolShowcase': compile('../src/modules/landing/ToolShowcase.tsx', { './LandingMotion': motionParts, './landingTools': toolData, './ToolCards': toolCards }),
  './HowToStart': compile('../src/modules/landing/HowToStart.tsx', { './LandingMotion': motionParts }),
  '@/components/ui/Logo': logo,
  './LandingMotion': motionParts,
  './LandingHeader': compile('../src/modules/landing/LandingHeader.tsx', { '@/components/ui/Logo': logo, './LandingMotion': motionParts }),
  './InstallSection': compile('../src/modules/landing/InstallSection.tsx', { './LandingMotion': motionParts }),
  './Faq': compile('../src/modules/landing/Faq.tsx', { './LandingMotion': motionParts }),
});
const stub = name => moduleUrl(`import {createElement} from ${JSON.stringify(import.meta.resolve('react'))}; export default function Mock({children}) { return createElement('div', {'data-test': ${JSON.stringify(name)}}, children); }`);
const imports = {
  './components/BackNavigation': compile('../src/components/BackNavigation.tsx', { '@/lib/backStack': new URL('../src/lib/backStack.ts', import.meta.url).href }),
  './modules/landing/LandingPage': landing,
  './store/useAuthStore': moduleUrl('export const useAuthStore = selector => selector ? selector(globalThis.__landingAuth) : globalThis.__landingAuth;'),
};
for (const [path, name] of Object.entries({
  './components/BrandMetadata': 'metadata', './components/AppUpdates': 'app-updates', './components/ui/LoadingScreen': 'loading', './layouts/MainLayout': 'layout', './components/WorkspaceSync': 'sync', './components/OfflineWorkspace': 'offline-workspace',
  './modules/messenger/MessengerProvider': 'messenger-provider',
  './modules/messenger/StandaloneMessenger': 'standalone-messenger',
  './modules/auth/AuthPage': 'auth', './modules/dashboard/Dashboard': 'dashboard', './modules/workspace/WorkspaceHome': 'workspace', './modules/marketplace/MarketplacePage': 'marketplace', './modules/messenger/MessengerPage': 'messenger',
  './modules/auth/PasswordResetPage': 'password-reset',
  './modules/norpad/NorPad': 'norpad', './modules/timer/Timer': 'timer', './modules/ruby/RubyAI': 'ruby',
  './modules/profile/ProfilePage': 'profile', './modules/teacher/TeacherDashboard': 'teacher',
  './modules/profile/SharedProfilePage': 'shared-profile',
  './modules/profile/AccountActions': 'account-actions',
  './modules/teacher/TeacherCourses': 'teacher-courses', './modules/teacher/TeacherCourseEditor': 'course-editor', './modules/courses/CourseViewer': 'course-viewer',
  './modules/courses/CourseProgressSync': 'course-progress-sync',
})) imports[path] = stub(name);
const { default: App } = await import(compile('../src/App.tsx', imports));
const render = path => renderToStaticMarkup(createElement(MemoryRouter, { initialEntries: [path] }, createElement(App)));
try {
  globalThis.__landingAuth = { isLoading: false, isAuthenticated: false, user: null };
  assert.ok(render('/chat').includes('data-test="standalone-messenger"'));
  assert.ok(render('/auth/reset').includes('data-test="password-reset"'), 'recovery is available before sign-in');
  render('/'); // Begin loading the public-only lazy module.
  await new Promise(resolve => setImmediate(resolve));
  const html = render('/');
  assert.ok(html.includes('id="landing-main"'), 'root shows landing only after confirming an anonymous session');
  assert.ok(!html.includes('data-test="dashboard"'));
  assert.ok(html.includes('href="/auth"'));
  assert.ok(html.includes('id="features"'));
  assert.ok(!html.includes('data-test="app-updates"'), 'the landing never mounts automatic update checks or prompts');
  for (const path of ['/auth', '/marketplace', '/marketplace/1', '/u/someone', '/app', '/teacher']) {
    assert.ok(!render(path).includes('data-test="app-updates"'), `${path}: public and unauthenticated routes never mount the app update watcher`);
  }
  for (const section of ['home', 'features', 'workspace', 'install', 'faq']) {
    assert.ok(html.includes(`id="${section}"`));
  }
  const navigation = html.slice(html.indexOf('<header'), html.indexOf('</header>'));
  for (const target of ['features', 'workspace', 'install']) assert.ok(navigation.includes(`href="/#${target}"`), `${target}: landing navigation remains usable`);
  for (const target of [...html.matchAll(/href="\/?#([^"]+)"/g)].map(match => match[1])) assert.ok(html.includes(`id="${target}"`), `${target}: navigation target exists`);
  assert.ok(!/roadmap/i.test(html), 'public landing does not expose a product roadmap');
  assert.equal((html.match(/<section /g) ?? []).length, 5, 'founder layout contains introduction, tools, how-to, installation and FAQ');
  assert.ok(html.includes('Ustoz sifatida ro‘yxatdan o‘tish ochiq.') && !html.includes('hozircha yopiq'), 'teacher availability is factual');
  assert.match(html, /<h1 id="landing-title"><span>AnorDesk<\/span>/);
  assert.ok(!/<textarea|contenteditable/.test(html), 'the public page never asks visitors to operate an application demo');
  assert.ok(html.includes('href="/auth?mode=register"'), 'starting immediately opens the real registration route');
  assert.ok(html.includes('/landing/norpad.webp') && html.includes('/landing/norpad-mobile.webp'), 'real product images include a readable phone source');
  assert.ok(!html.includes('Mitoz'), 'retired biology example is not presented');
  assert.ok(!html.includes('<source src="/landing/norpad.webm'), 'server render never eagerly downloads preview videos');
  assert.ok(!html.includes('/landing/tour-desktop.mp4') && !html.includes('/landing/tour-mobile.mp4'), 'public server HTML shows the poster without eagerly requesting tour videos');
  assert.ok(html.includes('Namunaviy suhbat'), 'the recorded AI demonstration is clearly labelled as a sample');
  assert.ok(!html.includes('Muhammadmaqsud'), 'landing describes the community rather than a solo founder');

  for (const path of ['/app', '/teacher']) {
    globalThis.__landingAuth = { isLoading: true, isInitializing: true, isAuthenticated: false, user: null };
    assert.ok(render(path).includes('data-test="loading"'), `${path}: wait for cookie restoration before rendering`);
    assert.ok(!render(path).includes('data-test="app-updates"'), 'no update prompt during session restoration');
    globalThis.__landingAuth = { isLoading: false, sessionError: 'offline', isAuthenticated: false, user: null };
    assert.ok(!render(path).includes('data-test="loading"'), `${path}: anonymous startup failures go to sign-in recovery`);
    assert.ok(!render(path).includes('data-test="layout"'), 'recovery never mounts an unverified account workspace');
  }
  for (const state of [{ isLoading: true, isInitializing: true }, { isLoading: false, sessionError: 'offline' }]) {
    globalThis.__landingAuth = { ...state, isAuthenticated: false, user: null };
    for (const path of ['/auth', '/auth/', '/auth/?google=success&app=1']) {
      assert.ok(render(path).includes('data-test="auth"'), `${path}: sign-in recovery stays available`);
      assert.ok(!render(path).includes('data-test="loading"'));
    }
    assert.ok(render('/chat').includes('data-test="standalone-messenger"'), 'standalone Messenger can render its sign-in recovery');
  }
  for (const state of [{ isLoading: true, isInitializing: true }, { isLoading: false, sessionError: 'offline' }]) {
    globalThis.__landingAuth = { ...state, isAuthenticated: false, user: null };
    assert.ok(render('/').includes('id="landing-main"'), 'public content never depends on the private session API');
  }
  for (const role of ['STUDENT', 'TEACHER']) {
    globalThis.__landingAuth = { isLoading: false, isAuthenticated: true, user: { role, profile: { onboardingComplete: true } } };
    const publicHome = render('/');
    assert.ok(publicHome.includes('id="landing-main"'), `${role}: the ordinary browser homepage always stays public`);
    assert.ok(publicHome.includes(`href="${role === 'TEACHER' ? '/teacher' : '/app'}"`));
    assert.ok(publicHome.includes('Davom etish'), 'restored sessions get a working continue action');
    assert.ok(!publicHome.includes('data-test="app-updates"'));
    if (role === 'STUDENT') assert.ok(render('/u/someone').includes('data-test="shared-profile"'), 'student shared profiles remain accessible');
    else assert.ok(!render('/u/someone').includes('data-test="shared-profile"'), 'paused teacher sessions cannot enter shared application views');
  }
  globalThis.__landingAuth = { isLoading: false, isAuthenticated: false, user: null };
  assert.ok(render('/u/someone').includes('data-test="shared-profile"'), 'anonymous visitors can open a shared public profile');
  globalThis.__landingAuth = { isLoading: false, isAuthenticated: true, user: { role: 'STUDENT', profile: { onboardingComplete: true } } };
  assert.ok(render('/app').includes('data-test="dashboard"'));
  assert.ok(render('/app').includes('data-test="app-updates"'), 'signed-in student workspaces retain automatic updates');
  assert.ok(render('/profile').includes('data-test="app-updates"'));
  for (const path of ['/marketplace', '/marketplace/1']) assert.ok(!render(path).includes('data-test="app-updates"'), 'the public catalogue stays quiet even with a restored account');
  assert.ok(!render('/app').includes('data-test="workspace"'), 'Home must not render the Workspace library');
  assert.ok(render('/app/workspace').includes('data-test="workspace"'));
  assert.ok(!render('/app/workspace').includes('data-test="dashboard"'), 'Workspace is separate from Home');
  assert.ok(render('/app/marketplace').includes('data-test="marketplace"'));
  assert.ok(render('/app/norpad').includes('data-test="norpad"'));
  assert.ok(render('/app/timer').includes('data-test="timer"'));
  assert.ok(render('/app/messenger').includes('data-test="messenger"'));
  assert.ok(!render('/teacher/messenger').includes('data-test="messenger"'), 'students cannot render teacher routes');
  assert.ok(render('/auth').includes('data-test="auth"'));
  globalThis.__landingAuth = { isLoading: false, isAuthenticated: false, user: null };
  assert.ok(!render('/app').includes('data-test="dashboard"'), 'anonymous users cannot render Home');
  assert.ok(!render('/app/workspace').includes('data-test="workspace"'));
  assert.ok(!render('/app/marketplace').includes('data-test="marketplace"'));
  assert.ok(!render('/app/messenger').includes('data-test="messenger"'), 'Messenger requires authentication');
  globalThis.__landingAuth = { isLoading: false, isAuthenticated: true, user: { role: 'TEACHER', profile: { onboardingComplete: true } } };
  assert.ok(!render('/app').includes('data-test="dashboard"'), 'student dashboard remains role-protected');
  for (const path of ['/teacher', '/teacher/messenger', '/app', '/chat', '/auth']) {
    const paused = render(path);
    assert.ok(paused.includes('Ustoz rejimi vaqtincha to‘xtatilgan.'), `${path}: teacher sessions show the pause explanation`);
    assert.ok(paused.includes('data-test="account-actions"'), 'paused accounts can sign out');
    assert.ok(!paused.includes('data-test="app-updates"') && !paused.includes('data-test="messenger"'));
  }
  assert.ok(!render('/app/messenger').includes('data-test="messenger"'), 'teachers use their own Messenger route');
  for (const [role, routes] of [['STUDENT', [['/app','dashboard'],['/app/norpad','norpad'],['/app/timer','timer'],['/app/messenger','messenger']]]]) {
    globalThis.__landingAuth = { isLoading:false, isAuthenticated:true, user:{role,profile:{onboardingComplete:false}} };
    for(const [path, name] of routes) assert.ok(render(path).includes(`data-test="${name}"`),`${path}: an incomplete profile must not block navigation`);
  }
  globalThis.__landingInstalled = true;
  assert.ok(!render('/').includes('id="landing-main"'), 'installed root redirects into the private workspace');
  globalThis.__landingAuth = { isLoading: false, isAuthenticated: false, user: null };
  assert.ok(!render('/').includes('id="landing-main"'), 'anonymous installed-window root never displays the public landing');
  assert.ok(!render('/app').includes('id="landing-main"'), 'app shortcut still uses its private entry');
  for (const state of [{ isLoading: true, isInitializing: true }, { isLoading: false, sessionError: 'offline' }]) {
    globalThis.__landingAuth = { ...state, isAuthenticated: false, user: null };
    for (const path of ['/', '/app', '/app/']) {
      assert.ok(!render(path).includes('id="landing-main"'), 'installed startup never exposes the landing');
      assert.ok(!render(path).includes('data-test="loading"'), 'installed entry reaches sign-in while a saved session is checked');
    }
  }
} finally { delete globalThis.__landingAuth; delete globalThis.__landingInstalled; }
console.log('PASS: anonymous landing, session loading/error gates, public-first browser entry, explicit continue actions and role protection');
