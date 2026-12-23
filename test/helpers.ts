import assert from 'node:assert/strict';
import { BEACONS, BEACON_LEVEL, CARDS, DISTRICTS, LANTERNS, districtSpaces } from '../src/engine/board.ts';
import { actor, options } from '../src/engine/engine.ts';
import type { State } from '../src/engine/types.ts';

/** Things that must be true after every single action. */
export function invariants(s: State) {
  const deeds = Object.values(s.deeds);
  assert.equal(s.lanterns + deeds.reduce((t, d) => t + (d.level < BEACON_LEVEL ? d.level : 0), 0), LANTERNS, 'lanterns leaked');
  assert.equal(s.beacons + deeds.filter(d => d.level === BEACON_LEVEL).length, BEACONS, 'beacons leaked');
  assert.ok(s.lanterns >= 0 && s.beacons >= 0, 'oversold');
  for (const p of s.players) assert.ok(Number.isInteger(p.cash) && p.cash >= 0, 'bad cash');
  for (const d of deeds) assert.ok(d.owner === -1 || !s.players[d.owner].out, 'ghost owner');
  DISTRICTS.forEach((_, i) => {
    const l = districtSpaces(i).map(j => s.deeds[j]);
    assert.ok(Math.max(...l.map(d => d.level)) - Math.min(...l.map(d => d.level)) <= 1, 'uneven district');
    if (l.some(d => d.level)) assert.ok(l.every(d => d.owner === l[0].owner && !d.pawned), 'lit district split or pawned');
  });
  assert.equal(s.deck.length + s.discard.length + s.players.reduce((t, p) => t + p.flares, 0), CARDS.length, 'cards leaked');
  if (s.phase.k !== 'over') assert.ok(options(s, actor(s)).length > 0, `stuck in ${s.phase.k}`);
  if (s.phase.k !== 'debt') assert.equal(s.debts.length, 0, 'unpaid debts');
}
