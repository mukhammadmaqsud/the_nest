import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const dataModule = code => `data:text/javascript;base64,${Buffer.from(code).toString('base64')}`;
const calls = [];
globalThis.__studentApiCalls = calls;
const apiModule = dataModule('export const api=(...a)=>{ globalThis.__studentApiCalls.push(a); return Promise.resolve({ ok: true }); };');
let code = ts.transpileModule(readFileSync(new URL('../src/services/studentApi.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
code = code.replaceAll("'@/lib/api'", JSON.stringify(apiModule));
const { studentApi } = await import(dataModule(code));

await studentApi.getGroups();
await studentApi.getTasks(12);
await studentApi.joinGroup('k7m2qx9p');
await studentApi.submitTask(12, 34, { content: 'salom' });

assert.equal(calls[0][0], '/student/groups/');
assert.equal(calls[1][0], '/student/groups/12/tasks/');
assert.deepEqual(JSON.parse(calls[2][1].body), { invite_code: 'k7m2qx9p' }, 'the join request only carries the invite code');
assert.equal(calls[3][0], '/student/groups/12/tasks/34/submit/');
assert.equal(calls[3][1].method, 'POST');
assert.deepEqual(JSON.parse(calls[3][1].body), { content: 'salom' });
calls.length = 0;
await studentApi.submitTask(1, 2, { content: '', file_url: 'https://cdn.example.com/hw.pdf' });
assert.deepEqual(JSON.parse(calls[0][1].body), { content: '', file_url: 'https://cdn.example.com/hw.pdf' }, 'file links are sent without rewrites');

calls.length = 0;
await studentApi.getGroupDetail(12);
await studentApi.getLessons(12);
await studentApi.getHandouts(12);
await studentApi.getTodoDays(12);
await studentApi.toggleTodoItem(12, 77, true);
await studentApi.getChat(12, 90);
await studentApi.sendChat(12, 'salom');
await studentApi.getClasses(undefined, 'IELTS999');
assert.deepEqual(calls.map(call => call[0]), [
  '/student/groups/12/',
  '/student/groups/12/lessons/',
  '/student/groups/12/handouts/',
  '/student/groups/12/todo-days/',
  '/student/groups/12/todo-items/77/toggle/',
  '/student/groups/12/chat/?after=90',
  '/student/groups/12/chat/',
  '/student/classes/?q=IELTS999',
], 'three-tab class content calls the routed endpoints');
assert.deepEqual(JSON.parse(calls[4][1].body), { completed: true }, 'to-do ticks carry an explicit target state');

// The client paths must match the routed Django endpoints.
const urls = readFileSync(new URL('../backend/classroom/urls.py', import.meta.url), 'utf8');
for (const route of [
  'api/student/groups/',
  'api/student/groups/<int:group_id>/tasks/',
  'api/student/groups/<int:group_id>/tasks/<int:task_id>/submit/',
  'api/student/groups/join/',
  'api/student/groups/<int:group_id>/',
  'api/student/groups/<int:group_id>/lessons/',
  'api/student/groups/<int:group_id>/handouts/',
  'api/student/groups/<int:group_id>/todo-days/',
  'api/student/groups/<int:group_id>/todo-items/<int:item_id>/toggle/',
  'api/student/groups/<int:group_id>/chat/',
]) {
  assert.ok(urls.includes(`'${route}'`), `backend is missing the ${route} route`);
}

// Classroom pages must only use keys that both language catalogs define.
const uz = JSON.parse(readFileSync(new URL('../src/i18n/uz.json', import.meta.url), 'utf8'));
const en = JSON.parse(readFileSync(new URL('../src/i18n/en.json', import.meta.url), 'utf8'));
for (const file of ['StudentClass.tsx']) {
  const source = readFileSync(new URL(`../src/modules/classroom/${file}`, import.meta.url), 'utf8');
  const keys = [...source.matchAll(/\bt\(\s*'([^']+)'/g)].map(match => match[1]);
  assert.ok(keys.length >= 10, `${file} is expected to use the translation catalog`);
  for (const key of keys) assert.ok(Object.hasOwn(uz, key) && Object.hasOwn(en, key), `${file} uses an undefined translation key: ${key}`);
  assert.ok(!/toLocaleDateString\(/.test(source), `${file} formats dates through formatDate, not raw browser locales`);
}

// Workspace hosts the classes list; only the class page keeps its own route.
const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
assert.ok(app.includes('path="/app/groups/:groupId"'), 'the class page route is registered');
assert.ok(app.includes('path="/app/groups" element={<LegacyRedirect to="/app/workspace" />}'), 'the old list page redirects into Workspace');
const nav = readFileSync(new URL('../src/lib/workspaceNavigation.ts', import.meta.url), 'utf8');
assert.ok(!nav.includes("/app/groups"), 'classes are no longer a separate menu destination');
const workspace = readFileSync(new URL('../src/modules/workspace/WorkspaceHome.tsx', import.meta.url), 'utf8');
assert.ok(workspace.includes("t('class.myClasses')") && workspace.includes('/app/groups/'), 'Workspace lists my classes with links into the class page');

console.log('PASS: student classroom API paths match Django routes, the three-tab class page speaks both catalogs, dates stay locale-safe and Workspace hosts classes');
