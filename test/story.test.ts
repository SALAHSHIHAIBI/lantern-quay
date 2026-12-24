// The commentators: which moments they notice, when they keep quiet, and that every line they can say has its recording.
import assert from 'node:assert/strict';
import { existsSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { MOMENTS, clip, type Line } from '../src/client/contract.ts';
import { Chooser, GAPS, Patience, Story } from '../src/client/story.ts';
import talk from '../src/designs/classic/talk.ts';
import { groupSpaces } from '../src/engine/board.ts';
import { newGame } from '../src/engine/engine.ts';
import type { Event } from '../src/engine/types.ts';

const lines = (): Line[] => [talk.any, ...talk.own!, talk.nudge!, talk.adults!.any, talk.adults!.nudge].flatMap(x => Object.values(x)).flat(9 as 1) as unknown as Line[];
test('every line has its recording, and every recording its line', () => {
  const want = new Set(lines().map(clip)); assert.equal(want.size, new Set(lines().map(l => `${l.who}${l.text}`)).size);
  assert.deepEqual([...want].filter(f => !existsSync(`src/designs/classic/talk/${f}`)), []);
  assert.deepEqual(readdirSync('src/designs/classic/talk').filter(f => f.endsWith('.mp3') && !want.has(f)), []);
  for (const m of MOMENTS) assert.ok(talk.any[m]?.length || talk.own!.every(o => o[m]?.length), `nothing to say about ${m}`);
  assert.equal(talk.own!.length, 8);
});
test('small rents pass unnoticed, and a set is news only once', () => {
  const s = newGame(3, 1), g = groupSpaces(1), story = new Story(), rent = (amount: number): Event => ({ e: 'pay', from: 0, to: 1, amount, why: 'rent', space: 30 });
  assert.equal(story.see({ e: 'turn', p: 0 }, s)?.when, 'start'); assert.equal(story.see(rent(26), s), null); assert.deepEqual(story.see(rent(400), s), { when: 'rent', p: 0 });
  s.players[0].cash = 40; assert.equal(story.see(rent(60), s)?.when, 'rent', 'a small rent hurts somebody with little left');
  for (const d of g) s.deeds[d] = { owner: 1, level: 0, mortgaged: false };
  assert.deepEqual(story.see({ e: 'traded', from: 0, to: 1 }, s), { when: 'set', p: 1 }); assert.equal(story.see({ e: 'traded', from: 0, to: 1 }, s)?.when, 'trade', 'the set is old news');
  assert.equal(story.see({ e: 'build', p: 1, space: g[0] }, s)?.when, 'house'); s.deeds[g[0]].level = 5; assert.equal(story.see({ e: 'build', p: 1, space: g[0] }, s)?.when, 'hotel');
  assert.equal(story.see({ e: 'move', p: 2, from: 30, to: 10, how: 'jail' }, s)?.when, 'jail'); assert.equal(story.see({ e: 'over', winner: 1 }, s)?.when, 'over');
});
const notebook = () => { let v = ''; return { get: () => v, set: (x: string) => { v = x; } }; };
test('they do not talk over each other, leave pauses, and never say a line twice in a game', () => {
  const c = new Chooser(talk, notebook()); assert.ok(c.pick('jail', 5, 10, false)); assert.equal(c.pick('jail', 5, 10, true), null); assert.ok(c.pick('over', 5, 10, true), 'the end of the game cannot wait');
  c.done(100); assert.equal(c.pick('hotel', -1, 102, false), null); assert.ok(c.pick('hotel', -1, 110, false)); assert.equal(c.pick('hotel', -1, 999, false), null, 'not the same kind of moment twice running');
  const n = talk.any.rent!.length, others = MOMENTS.filter(m => m !== 'rent' && m !== 'hotel' && m !== 'over'), heard: unknown[] = []; for (let i = 0; i <= n; i++) { heard.push(c.pick('rent', -1, 9999, false)); c.pick(others[i], -1, 9999, false); }
  assert.equal(new Set(heard.slice(0, n)).size, n); assert.equal(heard[n], null, 'silence is better');
});
test('the next game starts with what was not heard yet, also after the page was opened again', () => {
  const book = notebook(), n = talk.any.jail!.length, game = () => { const c = new Chooser(talk, book, undefined, () => 0.99); c.begin(); return c.pick('jail', -1, 0, false); }, games = Array.from({ length: n * 2 }, game);
  assert.equal(new Set(games.slice(0, n)).size, n); assert.deepEqual(games.slice(n), games.slice(0, n), 'then the ones heard longest ago');
  const c = new Chooser(talk, book, undefined, () => 0); c.begin(); assert.equal(c.pick('tax', -1, 0, false)?.length, 1); c.begin(); assert.equal(c.pick('tax', -1, 0, false), null, 'an old joke may be left out'); assert.ok(c.pick('over', -1, 0, false));
  assert.ok(new Chooser(talk, { get: () => 'nonsense', set() {} }).pick('jail', -1, 0, false));
});
test('strong language is said only where it was asked for, and then instead of the clean lines', () => {
  const rude = new Set(Object.values(talk.adults!).flatMap(x => Object.values(x)).flat(9 as 1).map(l => (l as unknown as Line).text)); let on = false; const c = new Chooser(talk, notebook(), () => on), is = (l: Line[] | null) => l!.some(x => rude.has(x.text));
  for (const m of MOMENTS) { on = false; c.begin(); assert.ok(!is(c.pick(m, 2, 0, false)), m); on = true; c.begin(); assert.ok(is(c.pick(m, 2, 0, false)), m); }
  on = false; for (let i = 0; i < 30; i++) for (const w of ['roll', 'end'] as const) assert.ok(!is(c.nudge(w, 2, i % 7)));
  on = true; assert.deepEqual(Array.from({ length: 5 }, () => is(c.nudge('roll', 2, 0))), [true, true, true, true, false], 'the clean reminders come when these run out');
});
test('they remember who came back to a street, and who sold it', () => {
  const s = newGame(3, 1), story = new Story(), rent = (from: number): Event => ({ e: 'pay', from, to: 1, amount: 20, why: 'rent', space: 6 }), side = (deeds: number[]) => ({ cash: 0, deeds, cards: [] }) as never;
  assert.deepEqual([rent(0), rent(0), rent(0)].map(e => story.see(e, s)?.when), [undefined, undefined, 'third']);
  story.see({ e: 'traded', from: 2, to: 1 }, s, { from: 2, to: 1, give: side([6]), get: side([]) }); assert.equal(story.see(rent(2), s)?.when, 'back');
});
test('reminders come after a pause, grow impatient, and stop when the player acts or never comes', () => {
  const p = new Patience(), due = (key: string, from: number, to: number) => Array.from({ length: to - from }, (_, i) => p.due(key, from + i)).filter(n => n >= 0);
  assert.deepEqual(due('1/roll/0', 0, GAPS[0]), []); assert.equal(p.due('1/roll/0', GAPS[0]), 0); p.touch(GAPS[0] + 10); assert.equal(p.due('1/roll/0', GAPS[0] + GAPS[1] + 5), -1, 'the pause starts after the last word');
  assert.deepEqual(due('2/end/0', 100, 100 + GAPS[0]), [], 'a new choice starts afresh'); assert.deepEqual(due('2/end/0', 200, 2000), GAPS.map((_, i) => i)); assert.deepEqual(due('', 2000, 3000), []);
  const c = new Chooser(talk), first = c.nudge('roll', 5, 0)!; assert.equal(first[0], talk.own![5].call); assert.ok(talk.nudge!.roll[0].some(x => x[0] === first[1]));
  const firsts = Array.from({ length: 3 }, () => c.nudge('roll', 5, 0)![1]); assert.equal(new Set([first[1], ...firsts]).size, 4, 'each is heard once before any comes back');
  assert.ok(talk.nudge!.late.at(-1)!.includes(c.nudge('end', -1, 99)!));
});
