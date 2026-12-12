import { test } from 'node:test';
import assert from 'node:assert/strict';
import { unsupportedCalls, checkRuntime } from '../scripts/check-hermes-compat.mjs';
import { resolve } from 'node:path';

test('checks actual calls, including optional and computed access, without matching comments or text', () => {
  const code = `// values.toSorted()
    const label = "items.at(-1)";
    values.toSorted(compare);
    values?.toReversed();
    values['toSpliced'](0, 1);
    const last = values.at(-1);`;
  assert.deepEqual(
    unsupportedCalls(code).map((item) => item.method),
    ['toSorted', 'toReversed', 'toSpliced', 'at'],
  );
  assert.deepEqual(
    unsupportedCalls(
      'const sorted = [...items].sort(compare); const last = items[items.length - 1];',
    ),
    [],
  );
});
test('all owned native runtime sources avoid unavailable array methods', () => {
  assert.deepEqual(checkRuntime(resolve(import.meta.dirname, '..')), []);
});
