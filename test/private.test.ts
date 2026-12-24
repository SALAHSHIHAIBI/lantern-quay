// The code is public, so personal email addresses must stay out of it.
import assert from 'node:assert/strict';
import { test } from 'node:test';
// @ts-expect-error a plain script without types
import { personal } from '../scripts/private.mjs';

test('personal email addresses are noticed, and the public ones are fine', () => {
  const own = ['some.one', 'mail.test'].join('@'); // not written out, or this file would be refused itself
  assert.deepEqual(personal(`Ann <${own}> and again ${own}`), [own]);
  assert.deepEqual(personal('1+ann@users.noreply.github.com, noreply@anthropic.com, ann@example.com, three@0.188.0, @types/node'), []);
});
