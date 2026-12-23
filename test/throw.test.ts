// What a hand does with the dice, and what kind of throw that is.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Grip } from '../src/client/throw.ts';

const flick = (dx: number, dy: number, ms: number, before?: (g: Grip) => number) => { const g = new Grip(0, 0, 0), t = before?.(g) ?? 0; for (let k = 1; k <= 6; k++) g.move((dx * k) / 6, (dy * k) / 6, t + (ms * k) / 6); return g.release(t + ms + 5); };
test('a flick keeps its direction and its strength', () => {
  const up = flick(0, -220, 80), right = flick(120, 0, 140), back = flick(-60, 60, 200); assert.equal(up.turn, 0); assert.equal(up.speed, 100); assert.equal(right.turn, 90); assert.ok(right.speed > 25 && right.speed < 50, `${right.speed}`); assert.equal(back.turn, -135); assert.ok(back.speed < right.speed);
});
test('swirling is felt while it lasts and gives the throw its spin', () => {
  const circle = (way: number) => (g: Grip) => { for (let k = 0; k <= 60; k++) g.move(40 * Math.cos((way * k) / 4), 40 * Math.sin((way * k) / 4), k * 12); assert.ok(g.level(722) > 40, `${g.level(722)}`); return 730; };
  const a = flick(0, -150, 90, circle(1)), b = flick(0, -150, 90, circle(-1)); assert.ok(a.spin > 40 && b.spin < -40, `${a.spin} ${b.spin}`); assert.ok(a.held > 800);
});
test('a tap, a tremble or a long wait is still a proper, gentle throw', () => {
  const g = new Grip(5, 5, 0); assert.deepEqual(g.release(60), { speed: 0, turn: 0, spin: 0, held: 60 }); const w = new Grip(0, 0, 0); w.move(200, 0, 50); assert.equal(w.level(3000), 0); assert.deepEqual([w.release(60000).speed, new Grip(0, 0, 0).release(60000).held], [0, 9999]);
});
