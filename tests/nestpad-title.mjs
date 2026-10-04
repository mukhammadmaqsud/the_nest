import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

let notify;
let disconnected = false;
globalThis.ResizeObserver = class {
  constructor(callback) { notify = callback; }
  observe() {}
  disconnect() { disconnected = true; }
};
const source = readFileSync(new URL('../src/modules/nestpad/titleSize.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext } }).outputText;
const { resizeTitle, observeTitleSize } = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`);
let measurements = 0;
let contentHeight = 78;
const field = { clientWidth: 0, style: { height: '900px' }, get scrollHeight() { measurements++; assert.equal(this.style.height, 'auto'); return contentHeight; } };
const cleanup = observeTitleSize(field);
assert.equal(measurements, 0, 'hidden editor must not be measured');
field.clientWidth = 280;
notify();
assert.equal(field.style.height, '78px', 'opening the mobile editor replaces the stale height');
notify();
assert.equal(measurements, 1, 'height changes must not cause an observer loop');
field.clientWidth = 500;
contentHeight = 40;
notify();
assert.equal(field.style.height, '40px', 'wider layouts shrink wrapped titles');
contentHeight = 120;
resizeTitle(field);
assert.equal(field.style.height, '120px', 'typing expands the title');
field.clientWidth = 0;
notify();
field.clientWidth = 500;
contentHeight = 40;
notify();
assert.equal(field.style.height, '40px', 'reopening at the same width also remeasures');
cleanup();
assert.equal(disconnected, true);
console.log('PASS: hidden mobile titles, opening, resizing, typing and observer cleanup');
