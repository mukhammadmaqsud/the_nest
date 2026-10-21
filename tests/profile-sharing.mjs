import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const source = ts.transpileModule(readFileSync(new URL('../src/lib/profileSharing.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
const sharing = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);
const values = new Map();
globalThis.sessionStorage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) };
try {
  assert.equal(sharing.publicProfileUrl(' AbduQodir ', 'https://anordesk.uz'), 'https://anordesk.uz/u/abduqodir');
  for (const nickname of ['', '../auth', '//evil.example', 'a?b=1', 'a#hash', 'a'.repeat(41)]) {
    assert.equal(sharing.publicProfilePath(nickname), null);
    assert.equal(sharing.publicProfileUrl(nickname, 'https://anordesk.uz'), '');
  }
  sharing.rememberProfileReturn('Abduqodir');
  assert.equal(sharing.pendingProfileReturn(), '/u/abduqodir');
  sharing.clearProfileReturn();
  assert.equal(sharing.pendingProfileReturn(), null);
  for (const path of ['https://evil.example', '//evil.example/u/name', '/u/../auth', '/u/name?redirect=evil', '/teacher', '/u/name#fragment']) {
    values.set('anordesk-profile-return', path);
    assert.equal(sharing.pendingProfileReturn(), null, 'return destination cannot escape the canonical profile path');
  }
  globalThis.sessionStorage = { getItem() { throw new Error('disabled'); }, setItem() { throw new Error('disabled'); }, removeItem() { throw new Error('disabled'); } };
  sharing.rememberProfileReturn('abduqodir');
  assert.equal(sharing.pendingProfileReturn(), null);
  sharing.clearProfileReturn();
} finally { delete globalThis.sessionStorage; }
console.log('PASS: canonical profile links, safe sign-in return destinations and unavailable session storage');
