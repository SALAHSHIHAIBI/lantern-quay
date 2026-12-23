// One test per rule in docs/RULES.md. Section numbers match.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BOARD, CARDS, FAIR, FOG, LANTERNS, N, WAGE, districtSpaces, pierToll, priceOf } from '../src/engine/board.ts';
import { RuleError, actor, apply, check, fortune, newGame, options, toll } from '../src/engine/engine.ts';
import { next } from '../src/engine/rng.ts';
import type { Action, State } from '../src/engine/types.ts';
import { invariants } from './helpers.ts';

const base = { dealt: 0, lateBonus: 0, tideEvery: 0, roundCap: 0 };
function table(n = 3, cfg = {}): State { const s = newGame(['A', 'B', 'C', 'D'].slice(0, n), 7, { ...base, ...cfg }); s.turn = 0; return s; }
/** Finds a generator state whose next two dice are a and b. */
function rig(s: State, a: number, b: number): State {
  for (let r = 0; ; r++) { const x = next(r), y = next(x.rng); if (Math.floor(x.value * 6) + 1 === a && Math.floor(y.value * 6) + 1 === b) { s.rng = r; return s; } }
}
const go = (s: State, a: Action, p = actor(s)) => { const r = apply(s, p, a).state; invariants(r); return r; };
const own = (s: State, p: number, d: number, level = 0) => { for (const i of districtSpaces(d)) { s.deeds[i].owner = p; s.deeds[i].level = level; } s.lanterns -= level * districtSpaces(d).length; };
const no = (s: State, a: Action, why: RegExp) => assert.match(check(s, actor(s), a) ?? 'allowed', why);

test('1 same seed and actions give the same game, and apply never edits its input', () => {
  const s = newGame(['A', 'B'], 42), copy = JSON.stringify(s);
  assert.deepEqual(apply(s, s.turn, { t: 'roll' }), apply(s, s.turn, { t: 'roll' }));
  assert.equal(JSON.stringify(s), copy);
});
test('2 passing the Gate pays the wage once', () => {
  const s = rig(table(), 1, 2); s.players[0].pos = N - 2;
  assert.equal(go(s, { t: 'roll' }).players[0].cash, s.players[0].cash + WAGE);
});
test('3 doubles roll again, and the third in a row goes to the fog', () => {
  let s = rig(table(), 1, 1); s.players[0].pos = 1; // lands on a card space or beyond; use an owned pier instead
  s.deeds[3 + 1].owner = 0; s.players[0].pos = 2;
  s = go(s, { t: 'roll' }); assert.equal(s.phase.k, 'roll'); assert.ok(s.again);
  s.doubles = 2; s = go(rig(s, 2, 2), { t: 'roll' });
  assert.equal(s.players[0].pos, FOG); assert.ok(s.players[0].fog); assert.equal(s.phase.k, 'manage');
});
test('4 fog: a double frees you but earns no extra roll', () => {
  const s = rig(table(), 5, 5); Object.assign(s.players[0], { pos: FOG, fog: true }); s.deeds[FOG + 10] && (s.deeds[FOG + 10].owner = 0);
  const r = go(s, { t: 'roll' }); assert.equal(r.players[0].fog, false); assert.equal(r.players[0].pos, FOG + 10); assert.equal(r.again, false);
});
test('4 fog: the third miss charges the pilot and then moves', () => {
  const s = rig(table(), 1, 2); Object.assign(s.players[0], { pos: FOG, fog: true, fogTries: 2 }); s.deeds[FOG + 3].owner = 0;
  const r = go(s, { t: 'roll' }); assert.equal(r.players[0].cash, s.players[0].cash - 60); assert.equal(r.players[0].pos, FOG + 3);
});
test('4 fog: a third miss with no coins pauses to raise money, then still moves', () => {
  const s = rig(table(), 1, 2); Object.assign(s.players[0], { pos: FOG, fog: true, fogTries: 2, cash: 10 }); s.deeds[FOG + 3].owner = 0;
  let r = go(s, { t: 'roll' }); assert.equal(r.phase.k, 'debt'); assert.equal(r.players[0].pos, FOG);
  r = go(r, { t: 'pawn', space: FOG + 3 }); assert.equal(r.players[0].pos, FOG + 3); assert.equal(r.phase.k, 'manage');
});
test('4 fog: paying or firing a flare frees you before the roll', () => {
  const s = table(); Object.assign(s.players[0], { pos: FOG, fog: true });
  assert.equal(go(s, { t: 'payPilot' }).players[0].fog, false); no(s, { t: 'useFlare' }, /no flare/);
  const card = CARDS.findIndex(c => c.fx.k === 'flare'); s.deck = s.deck.filter(i => i !== card); s.players[0].flares = 1;
  assert.ok(go(s, { t: 'useFlare' }).discard.includes(card));
});
test('5 lanterns go up evenly and come down evenly', () => {
  let s = table(); own(s, 0, 0); const [a, b, c] = districtSpaces(0);
  s = go(s, { t: 'build', space: a }); no(s, { t: 'build', space: a }, /evenly/);
  s = go(go(s, { t: 'build', space: b }), { t: 'build', space: c }); s = go(s, { t: 'build', space: a });
  no(s, { t: 'sell', space: b }, /evenly/); assert.equal(check(s, 0, { t: 'sell', space: a }), null);
});
test('5 building needs the whole district, with nothing pawned', () => {
  const s = table(); own(s, 0, 0); const [a, b] = districtSpaces(0);
  s.deeds[b].pawned = true; no(s, { t: 'build', space: a }, /Redeem/);
  s.deeds[b] = { owner: 1, level: 0, pawned: false }; no(s, { t: 'build', space: a }, /whole district/);
});
test('6 supply is limited, and a beacon hands back three lanterns', () => {
  let s = table(); own(s, 0, 6, 3); const [a] = districtSpaces(6), before = s.lanterns;
  s = go(s, { t: 'build', space: a }); assert.equal(s.deeds[a].level, 4); assert.equal(s.lanterns, before + 3); assert.equal(s.beacons, 6);
  const t = table(); own(t, 0, 0); own(t, 1, 1, 3); own(t, 1, 2, 3); t.deeds[districtSpaces(2)[0]].level = 3;
  own(t, 1, 3, 1); assert.equal(t.lanterns, 0); no(t, { t: 'build', space: districtSpaces(0)[0] }, /sold out/);
});
test('6 a beacon cannot be swapped down when lanterns have run out, but the district can be cleared', () => {
  let s = table(); own(s, 0, 6, 0); for (const i of districtSpaces(6)) s.deeds[i].level = 4; s.beacons -= 2;
  own(s, 1, 1, 3); own(s, 1, 2, 3); own(s, 1, 3, 1); assert.equal(s.lanterns, LANTERNS - 24);
  const a = districtSpaces(6)[0]; no(s, { t: 'sell', space: a }, /Too few lanterns/);
  const cash = s.players[0].cash; s = go(s, { t: 'strip', district: 6 }); assert.equal(s.players[0].cash, cash + 2 * 4 * 100); assert.equal(s.beacons, 7);
});
test('7 pawned deeds earn nothing, cost 10% extra to redeem, and lit districts cannot be pawned', () => {
  let s = table(); own(s, 0, 0); const [a] = districtSpaces(0), cash = s.players[0].cash;
  assert.equal(toll(s, a), pierToll(70, 0) * 2);
  s = go(s, { t: 'pawn', space: a }); assert.equal(s.players[0].cash, cash + 35); assert.equal(toll(s, a), 0);
  s = go(s, { t: 'redeem', space: a }); assert.equal(s.players[0].cash, cash + 35 - 39);
  s = go(s, { t: 'build', space: a }); no(s, { t: 'pawn', space: districtSpaces(0)[1] }, /Sell the lights/);
});
test('8 auction: goes round until all but the high bidder drop out, and the refuser may bid', () => {
  let s = rig(table(), 1, 1); s.players[0].pos = 2; s = go(s, { t: 'roll' }); assert.equal(s.phase.k, 'buy');
  s = go(s, { t: 'decline' }); assert.equal(actor(s), 1); no(s, { t: 'bid', amount: 5 }, /at least/); no(s, { t: 'bid', amount: 99999 }, /more coins/);
  s = go(s, { t: 'bid', amount: 20 }); s = go(s, { t: 'pass' }); assert.equal(actor(s), 0);
  s = go(s, { t: 'bid', amount: 30 }); s = go(s, { t: 'pass' });
  assert.equal(s.deeds[4].owner, 0); assert.equal(s.players[0].cash, 1270); assert.equal(s.phase.k, 'roll', 'the double still gives another roll');
});
test('8 auction: nobody bids, so it stays for sale', () => {
  let s = rig(table(2), 1, 2); s.players[0].pos = 1; s = go(s, { t: 'roll' }); s = go(s, { t: 'decline' }); s = go(s, { t: 'pass' }); s = go(s, { t: 'pass' });
  assert.equal(s.deeds[4].owner, -1); assert.equal(s.phase.k, 'manage');
});
test('9 trades: both sides are checked, lit districts are locked, and three offers is the limit', () => {
  let s = table(); own(s, 0, 0); own(s, 1, 1, 1); const [a] = districtSpaces(0), [b] = districtSpaces(1);
  const offer = (give: number[], get: number[], cash = 0): Action => ({ t: 'offer', to: 1, give: { deeds: give, cash, flares: 0 }, get: { deeds: get, cash: 0, flares: 0 } });
  no(s, offer([a], [b]), /Sell the lights/); no(s, offer([b], [a]), /does not own/); no(s, offer([a], []), /Both captains/); no(s, offer([], [6], -5), /not valid/);
  s.deeds[6].owner = 1; s = go(s, offer([a], [6], 50)); assert.equal(actor(s), 1);
  s = go(s, { t: 'accept' }); assert.equal(s.deeds[a].owner, 1); assert.equal(s.deeds[6].owner, 0); assert.equal(s.players[1].cash, 1350); assert.equal(actor(s), 0);
  for (let k = 0; k < 2; k++) s = go(go(s, offer([6], [a])), { t: 'reject' });
  no(s, offer([6], [a]), /enough offers/);
});
test('10 tolls rise with the tide', () => {
  const s = table(2, { tideEvery: 4 }); s.deeds[6].owner = 1; assert.equal(toll(s, 6), 30); s.round = 5; assert.equal(toll(s, 6), 38); s.round = 9; assert.equal(toll(s, 6), 45);
});
test('11 Night Fair purse collects dues, or nothing when the house rule is off', () => {
  for (const fairPot of [true, false]) {
    let s = rig(table(2, { fairPot }), 1, 2); s.players[0].pos = BOARD.findIndex(b => b.name === 'Harbour Dues') - 3; s = go(s, { t: 'roll' });
    assert.equal(s.pot, fairPot ? 110 : 0);
    s = go(s, { t: 'endTurn' }); s.players[1].pos = FAIR - 3; const cash = s.players[1].cash;
    s = go(rig(s, 1, 2), { t: 'roll' }); assert.equal(s.players[1].cash, cash + (fairPot ? 110 : 0)); assert.equal(s.pot, 0);
  }
});
test('12 going aground hands everything to the creditor and the game goes on', () => {
  let s = rig(table(), 1, 2); own(s, 1, 6, 0); for (const i of districtSpaces(6)) s.deeds[i].level = 4; s.beacons -= 2;
  s.players[0].pos = 32; s.players[0].cash = 100; s.deeds[6].owner = 0; const rich = s.players[1].cash;
  s = go(s, { t: 'roll' }); assert.ok(s.players[0].out); assert.equal(s.deeds[6].owner, 1); assert.equal(s.players[1].cash, rich + 100); assert.equal(s.turn, 1);
});
test('13 the round cap ends the game and the largest fortune wins', () => {
  let s = table(2, { roundCap: 1 }); s.phase = { k: 'manage' }; s.players[1].cash += 1; s = go(s, { t: 'endTurn' });
  s.phase = { k: 'manage' }; s = go(s, { t: 'endTurn' }); assert.deepEqual([s.phase.k, (s.phase as { winner: number }).winner], ['over', 1]); assert.equal(options(s, 0).length, 0);
});
test('13 the fortune target waits for the round to finish', () => {
  let s = table(2, { target: 4000 }); s.players[0].cash = 5000; s.phase = { k: 'manage' }; s = go(s, { t: 'endTurn' }); assert.equal(s.phase.k, 'roll');
  s.phase = { k: 'manage' }; s = go(s, { t: 'endTurn' }); assert.equal(s.phase.k, 'over'); assert.ok(fortune(s, 0) >= 4000);
});
test('bad input from a client is refused, never crashes', () => {
  const s = table(); s.deeds[1].owner = 0;
  for (const a of [null, {}, { t: 'x' }, { t: 'build', space: '__proto__' }, { t: 'pawn', space: 999 }, { t: 'pawn', space: null }, { t: 'strip', district: 1.5 }, { t: 'offer', to: 1 }, { t: 'offer', to: 1, give: { cash: 1e99, deeds: 'x', flares: 0 }, get: {} }, { t: 'bid', amount: NaN }])
    assert.throws(() => apply(s, 0, a as unknown as Action), RuleError);
  assert.throws(() => apply(s, 1, { t: 'roll' }), /not your turn/); assert.equal(priceOf(999), 0);
});
