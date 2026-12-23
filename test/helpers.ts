import assert from 'node:assert/strict';
import { CARDS, GROUPS, HOTEL, HOTELS, HOUSES, groupSpaces } from '../src/engine/board.ts';
import { actor, options } from '../src/engine/engine.ts';
import type { State } from '../src/engine/types.ts';

/** Things that must be true after every single action. */
export function invariants(s: State) {
  const deeds = Object.values(s.deeds);
  assert.equal(s.houses + deeds.reduce((t, d) => t + (d.level < HOTEL ? d.level : 0), 0), HOUSES, 'houses leaked');
  assert.equal(s.hotels + deeds.filter(d => d.level === HOTEL).length, HOTELS, 'hotels leaked');
  assert.ok(s.houses >= 0 && s.hotels >= 0, 'oversold');
  for (const p of s.players) assert.ok(Number.isInteger(p.cash) && p.cash >= 0, `bad cash ${p.cash}`);
  for (const d of deeds) assert.ok(d.owner === -1 || !s.players[d.owner].out, 'ghost owner');
  GROUPS.forEach((_, g) => {
    const l = groupSpaces(g).map(j => s.deeds[j]);
    assert.ok(Math.max(...l.map(d => d.level)) - Math.min(...l.map(d => d.level)) <= 1, 'uneven group');
    if (l.some(d => d.level)) assert.ok(l.every(d => d.owner === l[0].owner && !d.mortgaged), 'built group split or mortgaged');
  });
  CARDS.forEach((d, k) => assert.equal(s.decks[k].length + s.players.reduce((t, p) => t + p.passes.filter(x => x === k).length, 0), d.length, 'cards leaked'));
  if (s.phase.k !== 'over') assert.ok(options(s, actor(s)).length > 0, `stuck in ${s.phase.k}`);
  if (s.phase.k !== 'debt' && s.phase.k !== 'trade') assert.equal(s.debts.length, 0, `unpaid debts in ${s.phase.k}`);
}
