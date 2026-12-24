const assert = require('node:assert/strict');
const { test } = require('node:test');
const { selectFunctions } = require('./changed-edge-functions.cjs');

const functions = ['google-access-token', 'share-calendar', 'unsubscribe-calendar'];

test('selects only changed callable functions, including new functions', () => {
  assert.deepEqual(selectFunctions(functions, [
    'supabase/functions/share-calendar/index.ts',
    'supabase/functions/unsubscribe-calendar/index.ts',
    'client/app/index.tsx',
  ]), ['share-calendar', 'unsubscribe-calendar']);
});

test('shared code, root function files, and config changes redeploy all callable functions', () => {
  for (const changed of ['supabase/functions/_shared/google.ts', 'supabase/functions/deno.json', 'supabase/config.jsonc']) {
    assert.deepEqual(selectFunctions(functions, [changed]), functions);
  }
});

test('initial deployment selects all functions; unrelated or deleted functions select none', () => {
  assert.deepEqual(selectFunctions(functions, null), functions);
  assert.deepEqual(selectFunctions(functions, ['README.md', 'supabase/functions/deleted-function/index.ts']), []);
});
