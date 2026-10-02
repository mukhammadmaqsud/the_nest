import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const source = readFileSync(new URL('../src/lib/api.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText
  .replaceAll("'@/i18n'", JSON.stringify(new URL('../src/i18n/index.ts', import.meta.url).href));
const { api, ApiError } = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`);
const originalFetch = globalThis.fetch;
try {
  for (const [status, payload, expected] of [
    [401, { detail: 'Email or password is incorrect.' }, 'Elektron pochta yoki parol noto‘g‘ri.'],
    [400, { password: ['This password is too short. It must contain at least 8 characters.'] }, 'Parol kamida 8 ta belgidan iborat bo‘lishi kerak.'],
    [400, { nickname: ['Nickname is already taken.'] }, 'Bu foydalanuvchi nomi band.'],
    [500, { detail: 'Internal implementation details' }, 'Amalni bajarib bo‘lmadi. Qayta urinib ko‘ring.'],
  ]) {
    globalThis.fetch = async () => new Response(JSON.stringify(payload), { status });
    await assert.rejects(api('/auth/login/'), error => error instanceof ApiError && error.status === status && error.message === expected);
  }
  globalThis.fetch = async () => { throw new TypeError('Failed to fetch'); };
  await assert.rejects(api('/auth/login/'), error => error instanceof ApiError && error.status === 0 && error.message.startsWith('Serverga ulanib bo‘lmadi.'));
  globalThis.fetch = async () => new Response(JSON.stringify({ ok: true }));
  assert.deepEqual(await api('/auth/login/'), { ok: true }, 'successful responses remain unchanged');
} finally { globalThis.fetch = originalFetch; }
console.log('PASS: localized login, field validation, server and network errors; successful API data preserved');
