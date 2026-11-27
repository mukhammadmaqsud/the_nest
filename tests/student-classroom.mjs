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

// The client paths must match the routed Django endpoints.
const urls = readFileSync(new URL('../backend/classroom/urls.py', import.meta.url), 'utf8');
for (const route of ['api/student/groups/', 'api/student/groups/<int:group_id>/tasks/', 'api/student/groups/<int:group_id>/tasks/<int:task_id>/submit/', 'api/student/groups/join/']) {
  assert.ok(urls.includes(`'${route}'`), `backend is missing the ${route} route`);
}

// Classroom pages must only use keys that both language catalogs define.
const uz = JSON.parse(readFileSync(new URL('../src/i18n/uz.json', import.meta.url), 'utf8'));
const en = JSON.parse(readFileSync(new URL('../src/i18n/en.json', import.meta.url), 'utf8'));
for (const file of ['StudentGroups.tsx', 'StudentGroupTasks.tsx']) {
  const source = readFileSync(new URL(`../src/modules/classroom/${file}`, import.meta.url), 'utf8');
  const keys = [...source.matchAll(/\bt\(\s*'([^']+)'/g)].map(match => match[1]);
  assert.ok(keys.length >= 10, `${file} is expected to use the translation catalog`);
  for (const key of keys) assert.ok(Object.hasOwn(uz, key) && Object.hasOwn(en, key), `${file} uses an undefined translation key: ${key}`);
  assert.ok(!/toLocaleDateString\(/.test(source), `${file} formats dates through formatDate, not raw browser locales`);
}

// Workspace navigation and routes expose the student classroom.
const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
assert.ok(app.includes('path="/app/groups"') && app.includes('path="/app/groups/:groupId"'), 'student classroom routes are registered');
const nav = readFileSync(new URL('../src/lib/workspaceNavigation.ts', import.meta.url), 'utf8');
assert.ok(nav.includes("id: 'groups', to: '/app/groups'"), 'the groups destination is part of student navigation');

console.log('PASS: student classroom API paths match Django routes, pages speak both catalogs, dates stay locale-safe and navigation exposes the classroom');
