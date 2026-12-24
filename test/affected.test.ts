// A small change may be released after a quick check, but only when it is clear what it touches.
import assert from 'node:assert/strict';
import { existsSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
// @ts-expect-error a plain script without types
import { affected } from '../scripts/affected.mjs';

test('a contained change is tested where it matters, and anything else in full', () => {
  assert.deepEqual(affected(['src/client/three/walk.ts', 'README.md']).tests, ['play', 'show']);
  assert.deepEqual(affected(['src/designs/classic/talk/abc.mp3', 'src/designs/manchester/talk.ts']).tests, ['sound']);
  assert.deepEqual(affected(['test/browser/bid.test.ts', 'test/rules.test.ts']).tests, ['bid']); assert.deepEqual(affected([]).tests, []);
  for (const f of ['src/engine/engine.ts', 'src/table/table.ts', 'src/server/store.ts', 'src/client/link.ts', 'src/client/screen.ts', 'src/client/new.ts', 'package.json', 'deploy/server.sh', 'scripts/build.mjs', 'test/browser/table.ts']) assert.equal(affected(['src/client/three/walk.ts', f]).full, f);
});
test('every browser test it can name exists', () => {
  const all = readdirSync('src', { recursive: true }).map(f => 'src/' + String(f).replaceAll('\\', '/')).flatMap(f => affected([f]).tests ?? []); assert.ok(all.length);
  for (const t of new Set(all)) assert.ok(existsSync(`test/browser/${t}.test.ts`), t);
});
