import assert from 'node:assert/strict';
import { flushWorkspace, registerEditorFlush, setWorkspaceFlush } from '../src/lib/workspaceFlush.ts';

let pending = 'last typed characters';
let saved = '';
const unregister = registerEditorFlush(() => { saved = pending; pending = ''; });
setWorkspaceFlush(async () => { assert.equal(saved, 'last typed characters', 'editor must flush before server snapshot'); });
await flushWorkspace();
const newer = registerEditorFlush(() => { saved = 'new note'; });
unregister();
setWorkspaceFlush(async () => { assert.equal(saved, 'new note', 'old cleanup cannot unregister the next editor'); });
await flushWorkspace();
newer();
setWorkspaceFlush(async pull => { assert.equal(pull, true, 'trash restoration can pull the new server revision through normal sync'); });
await flushWorkspace(true);
setWorkspaceFlush(null);
await flushWorkspace();
console.log('PASS: immediate logout captures pending edits; editor cleanup preserves the new registration');
