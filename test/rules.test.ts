// One test per rule in docs/RULES.md. Section numbers match.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BOARD, CARDS, HOTEL, JAIL, N, PASS_CARD, groupSpaces, priceOf } from '../src/engine/board.ts';
import { bidding, RuleError, actor, apply, check, minBid, newGame, options, rent, unmortgageCost } from '../src/engine/engine.ts';
import { next } from '../src/engine/rng.ts';
import type { Action, Event, Side, State, Throw } from '../src/engine/types.ts';
import { invariants } from './helpers.ts';

function table(n = 3): State { const s = newGame(n, 7); s.turn = 0; return s; }
/** Finds a generator state whose next two dice are a and b. */
function rig(s: State, a: number, b: number): State {
  for (let r = 0; ; r++) { const x = next(r), y = next(x.rng); if (Math.floor(x.value * 6) + 1 === a && Math.floor(y.value * 6) + 1 === b) { s.rng = r; return s; } }
}
let last: Event[] = [];
const go = (s: State, a: Action, p = actor(s)) => { const r = apply(s, p, a); invariants(r.state); last = r.events; return r.state; };
const t = (s: State, k: Exclude<Action, { space: number } | { amount: number } | { group: number } | { to: number }>['t']) => go(s, { t: k } as Action);
/** Puts a player `steps` short of a space and rolls them onto it. */
const land = (s: State, space: number, a = 1, b = 2) => { s.players[s.turn].pos = (space - a - b + N) % N; return t(rig(s, a, b), 'roll'); };
const own = (s: State, p: number, g: number, level = 0) => {
  for (const i of groupSpaces(g)) { s.deeds[i] = { owner: p, level, mortgaged: false }; if (level === HOTEL) s.hotels--; else s.houses -= level; }
  return groupSpaces(g);
};
const no = (s: State, a: Action, code: string, p = actor(s)) => assert.equal(check(s, p, a) ?? 'allowed', code);
const side = (x: Partial<Side> = {}): Side => ({ cash: 0, deeds: [], passes: 0, ...x });
const offer = (to: number, give: Partial<Side>, get: Partial<Side>): Action => ({ t: 'offer', to, give: side(give), get: side(get) });
/** Puts one card on top of its deck, then lands on a space that draws from it. */
const draw = (s: State, deck: number, fx: (c: (typeof CARDS)[0][0]) => boolean, from = BOARD.findIndex((b, i) => i > 5 && b.kind === 'card' && b.deck === deck)) => {
  const id = CARDS[deck].findIndex(fx); s.decks[deck] = [id, ...s.decks[deck].filter(c => c !== id)];
  return land(s, from);
};

test('1 same seed and actions give the same game, and apply never edits its input', () => {
  const s = newGame(2, 42), copy = JSON.stringify(s);
  assert.deepEqual(apply(s, s.turn, { t: 'roll' }), apply(s, s.turn, { t: 'roll' })); assert.equal(JSON.stringify(s), copy);
  for (const n of [1, 9, 2.5]) assert.throws(() => newGame(n, 1), RuleError);
});
test('2 everyone starts on Go with 1,500, and 28 deeds, 32 houses and 12 hotels are in the bank', () => {
  const s = newGame(8, 3); assert.ok(s.players.every(p => p.cash === 1500 && p.pos === 0));
  assert.equal(Object.values(s.deeds).filter(d => d.owner === -1).length, 28); assert.deepEqual([s.houses, s.hotels], [32, 12]); assert.deepEqual(s.decks.map(d => d.length), [16, 16]);
});
test('3 passing or landing on Go pays 200 once', () => {
  let s = table(); s.players[0].pos = N - 2; s = t(rig(s, 5, 6), 'roll'); assert.equal(s.players[0].cash, 1700);
  assert.equal(land(table(), 0).players[0].cash, 1700);
});
test('4 doubles roll again, and the third in a row goes to jail without moving or passing Go', () => {
  let s = table(); s.deeds[6].owner = 0; s = land(s, 6, 2, 2); assert.equal(s.phase.k, 'roll'); assert.ok(s.again);
  s.doubles = 2; s.players[0].pos = N - 2; s = t(rig(s, 3, 3), 'roll');
  assert.deepEqual([s.players[0].pos, s.players[0].jail, s.players[0].cash, s.phase.k], [JAIL, true, 1500, 'manage']);
});
test('5 jail: a double frees you and moves you, with no extra roll', () => {
  const s = rig(table(), 5, 5); Object.assign(s.players[0], { pos: JAIL, jail: true }); const r = t(s, 'roll');
  assert.deepEqual([r.players[0].jail, r.players[0].pos, r.again, r.phase.k], [false, 20, false, 'manage']);
});
test('5 jail: the third miss pays 50 and then moves by that roll', () => {
  let s = rig(table(), 1, 2); Object.assign(s.players[0], { pos: JAIL, jail: true, tries: 2 }); s.deeds[13].owner = 0;
  s = t(s, 'roll'); assert.deepEqual([s.players[0].cash, s.players[0].pos, s.phase.k], [1450, 13, 'manage']);
});
test('5 jail: a third miss without 50 waits for the money, and then still moves', () => {
  let s = rig(table(), 1, 2); Object.assign(s.players[0], { pos: JAIL, jail: true, tries: 2, cash: 10 }); s.deeds[13].owner = 0;
  s = t(s, 'roll'); assert.deepEqual([s.phase.k, s.players[0].pos], ['debt', JAIL]);
  s = go(s, { t: 'mortgage', space: 13 }); assert.deepEqual([s.players[0].pos, s.phase.k, s.players[0].cash], [13, 'manage', 30]);
});
test('5 jail: paying or using a card frees you before the roll, and doubles then count as usual', () => {
  let s = table(); Object.assign(s.players[0], { pos: JAIL, jail: true }); no(s, { t: 'usePass' }, 'no-pass');
  s.deeds[14].owner = 0; const paid = t(s, 'payFine'); assert.equal(paid.players[0].cash, 1450); assert.ok(t(rig(paid, 2, 2), 'roll').again);
  s.decks[1] = s.decks[1].filter(c => c !== PASS_CARD[1]); s.players[0].passes = [1];
  s = t(s, 'usePass'); assert.equal(s.players[0].jail, false); assert.equal(s.decks[1].at(-1), PASS_CARD[1]);
});
test('5 jail: you still collect rent, and visiting costs nothing', () => {
  let s = table(); Object.assign(s.players[1], { pos: JAIL, jail: true }); s.deeds[39].owner = 1; s = land(s, 39); assert.equal(s.players[1].cash, 1550);
  assert.equal(land(table(), JAIL).players[0].jail, false);
});
test('6 an unowned deed can be bought at its price', () => {
  let s = land(table(), 39); assert.deepEqual(s.phase, { k: 'buy', space: 39 }); s = t(s, 'buy'); assert.deepEqual([s.players[0].cash, s.deeds[39].owner], [1100, 0]);
  const poor = land(table(), 39); poor.players[0].cash = 100; no(poor, { t: 'buy' }, 'no-money');
});
test('7 auction: anyone may bid, including the player who declined, and passing does not shut you out of a later bid', () => {
  let s = t(land(table(), 39), 'decline'); assert.equal(actor(s), 1); no(s, { t: 'bid', amount: 9 }, 'bid-low'); no(s, { t: 'bid', amount: 9999 }, 'no-money');
  s = go(s, { t: 'bid', amount: 10 }); s = t(s, 'pass'); assert.equal(actor(s), 0); s = go(s, { t: 'bid', amount: 11 });
  assert.equal(actor(s), 1); s = t(s, 'pass'); assert.equal(actor(s), 2, 'back in after a new bid'); s = t(s, 'pass');
  assert.deepEqual([s.deeds[39].owner, s.players[0].cash, s.phase.k], [0, 1489, 'manage']);
});
test('7 auction: leaving is for good, may be done at any moment, and everyone can see who is still in', () => {
  let s = t(land(table(4), 39), 'decline'); const where = () => [0, 1, 2, 3].map(q => bidding(s, q)).join(); assert.equal(where(), 'in,now,in,in');
  s = go(s, { t: 'leave' }, 3); assert.equal(actor(s), 1, 'still the same go'); assert.equal(where(), 'in,now,in,out'); no(s, { t: 'leave' }, 'out-of-auction', 3); no(s, { t: 'pass' }, 'not-turn', 2);
  s = go(s, { t: 'bid', amount: 10 }); assert.equal(where(), 'in,leads,now,out'); no(s, { t: 'leave' }, 'leading', 1); s = t(s, 'pass'); assert.equal(where(), 'now,leads,passed,out');
  s = go(s, { t: 'bid', amount: 20 }); assert.equal(actor(s), 1); s = t(s, 'leave'); assert.equal(actor(s), 2, 'back in after a new bid'); s = t(s, 'leave'); assert.deepEqual([s.deeds[39].owner, s.players[0].cash, s.phase.k], [0, 1480, 'manage']); assert.equal(bidding(s, 0), null); no(s, { t: 'leave' }, 'not-now');
  s = t(land(table(3), 39), 'decline'); s.players[0].cash = 5; assert.equal(where().slice(0, 9), 'short,now'); s = go(go(s, { t: 'leave' }, 2), { t: 'leave' }); assert.deepEqual([s.deeds[39].owner, last.map(e => e.e).join()], [-1, 'leave,unsold']);
});
test('7 auction: with no bids the deed stays with the bank, and a double still rolls again', () => {
  let s = land(table(2), 39, 2, 2); s = t(t(t(s, 'decline'), 'pass'), 'pass'); assert.deepEqual([s.deeds[39].owner, s.phase.k], [-1, 'roll']);
});
test('8 rent: double on an empty street of a full group, even if another deed in it is mortgaged', () => {
  const s = table(); s.deeds[37].owner = 1; assert.equal(rent(s, 37), 35); s.deeds[39].owner = 1; assert.equal(rent(s, 37), 70);
  s.deeds[39].mortgaged = true; assert.deepEqual([rent(s, 37), rent(s, 39)], [70, 0]); assert.equal(land(s, 39).players[0].cash, 1500);
});
test('8 rent: houses and hotels', () => {
  const s = table(); own(s, 1, 7, 3); assert.equal(rent(s, 39), 1400); s.deeds[39].level = 5; assert.equal(rent(s, 39), 2000);
});
test('8 rent: stations 25, 50, 100, 200, and utilities 4 or 10 times the dice', () => {
  const s = table(), st = [5, 15, 25, 35]; assert.deepEqual(st.map(i => { s.deeds[i].owner = 1; return rent(s, 5); }), [25, 50, 100, 200]);
  s.deeds[12].owner = 1; assert.equal(rent(s, 12, 7), 28); s.deeds[28].owner = 1; assert.equal(rent(s, 12, 7), 70);
});
test('9 taxes are 200 and 100, and Free Parking does nothing', () => {
  assert.equal(land(table(), 4).players[0].cash, 1300); assert.equal(land(table(), 38).players[0].cash, 1400);
  assert.equal(land(table(), 20).players[0].cash, 1500); assert.equal(land(table(), 30, 1, 2).players[0].pos, JAIL);
});
test('10 cards: moving, collecting, paying and going back', () => {
  let s = draw(table(), 0, c => c.k === 'goto' && c.to === 24); assert.deepEqual([s.players[0].pos, s.phase.k], [24, 'buy']);
  s = draw(table(), 0, c => c.k === 'goto' && c.to === 11, 36); assert.deepEqual([s.players[0].pos, s.players[0].cash], [11, 1700], 'passing Go pays');
  s = draw(table(), 0, c => c.k === 'back', 22); assert.equal(s.players[0].pos, 19);
  s = draw(table(), 0, c => c.k === 'back', 36); assert.equal(s.players[0].pos, 33, 'goes back onto the other deck'); assert.ok(last.filter(e => e.e === 'card').length === 2);
  assert.equal(draw(table(), 1, c => c.k === 'gain' && c.n === 200).players[0].cash, 1700); assert.equal(draw(table(), 1, c => c.k === 'pay' && c.n === 100).players[0].cash, 1400);
  s = draw(table(), 0, c => c.k === 'jail', 36); assert.deepEqual([s.players[0].pos, s.players[0].cash], [JAIL, 1500]);
});
test('10 cards: the next station pays double, and the next utility ten times a new throw', () => {
  let s = table(); s.deeds[15].owner = 1; s = draw(s, 0, c => c.k === 'station', 7); assert.deepEqual([s.players[0].pos, s.players[0].cash], [15, 1450]);
  s = table(); s.deeds[12].owner = 1; s = draw(s, 0, c => c.k === 'utility', 7); assert.equal(s.players[0].cash, 1500 - 10 * (s.dice[0] + s.dice[1])); assert.equal(last.filter(e => e.e === 'dice').length, 2);
});
test('10 cards: every player pays or is paid, and repairs count houses and hotels', () => {
  assert.deepEqual(draw(table(4), 1, c => c.k === 'fromEach').players.map(p => p.cash), [1530, 1490, 1490, 1490]);
  assert.deepEqual(draw(table(4), 0, c => c.k === 'toEach').players.map(p => p.cash), [1350, 1550, 1550, 1550]);
  const s = table(); own(s, 0, 0, 5); own(s, 0, 1, 2); assert.equal(draw(s, 1, c => c.k === 'repairs').players[0].cash, 1500 - 2 * 115 - 6 * 40);
});
test('10 cards: a get-out-of-jail card is kept, and the rest go to the bottom of their deck', () => {
  let s = draw(table(), 1, c => c.k === 'pass'); assert.deepEqual(s.players[0].passes, [1]); assert.equal(s.decks[1].length, 15);
  s = draw(table(), 1, c => c.k === 'gain' && c.n === 25); assert.equal(CARDS[1][s.decks[1].at(-1)!].k, 'gain'); assert.equal(s.decks[1].length, 16);
});
test('11 building: a full unmortgaged group, evenly, up to a hotel', () => {
  let s = table(); s.players[0].cash = 5000; const [a, b] = own(s, 0, 7); s.deeds[b].owner = 1; no(s, { t: 'build', space: a }, 'need-group'); s.deeds[b].owner = 0;
  s.deeds[b].mortgaged = true; no(s, { t: 'build', space: a }, 'group-mortgaged'); s.deeds[b].mortgaged = false;
  s = go(s, { t: 'build', space: a }); assert.equal(s.players[0].cash, 4800); no(s, { t: 'build', space: a }, 'build-evenly'); no(s, { t: 'build', space: 5 }, 'not-owner');
  for (const i of [b, a, b, a, b, a, b]) s = go(s, { t: 'build', space: i }); assert.equal(s.houses, 24);
  s = go(s, { t: 'build', space: a }); assert.deepEqual([s.deeds[a].level, s.houses, s.hotels], [HOTEL, 28, 11]); no(s, { t: 'build', space: a }, 'has-hotel');
});
test('11 building: allowed before or after rolling, on your own turn', () => {
  const s = table(); const [a] = own(s, 0, 0); assert.equal(check(s, 0, { t: 'build', space: a }), null); no(s, { t: 'build', space: a }, 'not-turn', 1);
  s.phase = { k: 'manage' }; assert.equal(check(s, 0, { t: 'build', space: a }), null); s.phase = { k: 'buy', space: 39 }; no(s, { t: 'build', space: a }, 'not-now');
});
test('12 selling: half price, evenly, and a hotel needs four houses in the bank', () => {
  let s = table(); const [a, b] = own(s, 0, 7, 2); s = go(s, { t: 'sell', space: a }); assert.equal(s.players[0].cash, 1600); no(s, { t: 'sell', space: a }, 'sell-evenly');
  s = go(s, { t: 'sell', space: b }); assert.equal(s.houses, 30);
  s = table(); const [c] = own(s, 0, 7, HOTEL); s.houses = 0; own(s, 1, 1, 0); for (const g of [1, 2, 3]) for (const i of groupSpaces(g)) s.deeds[i] = { owner: 1, level: 3, mortgaged: false };
  for (const i of groupSpaces(0)) s.deeds[i] = { owner: 1, level: 2, mortgaged: false }; s.houses = 1; invariants(s);
  no(s, { t: 'sell', space: c }, 'few-houses'); s = go(s, { t: 'strip', group: 7 });
  assert.deepEqual([s.houses, s.hotels, s.players[0].cash], [0, 12, 1500 + 9 * 100], 'ten levels came down to one house');
});
test('13 shortage: when more houses are wanted than the bank has, they are auctioned', () => {
  let s = table(); const [a] = own(s, 0, 0), [b] = own(s, 1, 1); for (const g of [5, 6]) own(s, 2, g, 4); own(s, 2, 2, 2); own(s, 2, 7, 0); s.houses = 1; s.deeds[37].level = 1; invariants(s);
  s = go(s, { t: 'build', space: a }); assert.equal(s.phase.k, 'claim'); assert.equal(actor(s), 1); s = t(s, 'want'); s = t(s, 'skip');
  assert.equal(s.phase.k, 'auction'); s = go(s, { t: 'bid', amount: 10 }, 0); s = go(s, { t: 'bid', amount: 60 }, 1); s = t(s, 'pass');
  assert.equal(s.phase.k, 'place'); no(s, { t: 'place', space: a }, 'cannot-place'); s = go(s, { t: 'place', space: b });
  assert.deepEqual([s.deeds[b].level, s.players[1].cash, s.houses, s.phase.k, actor(s)], [1, 1440, 0, 'roll', 0]); no(s, { t: 'build', space: a }, 'no-houses');
});
test('13 shortage: if nobody else wants it, the house is bought at its price', () => {
  let s = table(2); const [a] = own(s, 0, 0); own(s, 1, 1); s.houses = 1; for (const g of [5, 6]) for (const i of groupSpaces(g)) s.deeds[i] = { owner: 1, level: 4, mortgaged: false };
  s.houses = 8; s = go(s, { t: 'build', space: a }); s = t(s, 'skip'); assert.deepEqual([s.deeds[a].level, s.players[0].cash], [1, 1450]);
});
test('14 mortgages: half the price, no rent, 10% to lift, and never with buildings in the group', () => {
  let s = table(); const [a, b] = own(s, 0, 7); s = go(s, { t: 'mortgage', space: a }); assert.equal(s.players[0].cash, 1675); assert.equal(rent(s, a), 0); no(s, { t: 'mortgage', space: a }, 'already-mortgaged');
  s = go(s, { t: 'unmortgage', space: a }); assert.equal(s.players[0].cash, 1675 - 193, '175 plus 17.50, rounded up'); no(s, { t: 'unmortgage', space: a }, 'not-mortgaged');
  s = go(s, { t: 'build', space: a }); no(s, { t: 'mortgage', space: b }, 'sell-first'); assert.equal(unmortgageCost(5), 110);
});
test('15 trades: both sides are checked, and groups with buildings are locked', () => {
  let s = table(); s.deeds[1].owner = 0; s.deeds[5].owner = 1; const [m] = own(s, 1, 1, 1);
  no(s, offer(1, { deeds: [1] }, { deeds: [m] }), 'trade-buildings'); no(s, offer(1, { deeds: [5] }, { cash: 1 }), 'give-deed'); no(s, offer(1, { deeds: [1] }, {}), 'both-give');
  no(s, offer(1, { cash: 9999 }, { deeds: [5] }), 'give-cash'); no(s, offer(1, { cash: 1 }, { cash: 9999 }), 'get-cash'); no(s, offer(1, { cash: -5 }, { deeds: [5] }), 'bad-offer'); no(s, offer(0, { cash: 1 }, { deeds: [5] }), 'pick-player');
  no(s, offer(1, { passes: 1 }, { deeds: [5] }), 'give-pass'); s = go(s, offer(1, { deeds: [1], cash: 50 }, { deeds: [5] })); assert.equal(actor(s), 1);
  const yes = t(s, 'accept'); assert.deepEqual([yes.deeds[1].owner, yes.deeds[5].owner, yes.players[1].cash, actor(yes), yes.phase.k], [1, 0, 1550, 0, 'roll']); assert.equal(t(s, 'reject').deeds[1].owner, 0);
});
test('15 trades: a mortgaged deed costs its new owner 10% now, or can be lifted at once', () => {
  let s = table(); s.deeds[39] = { owner: 0, level: 0, mortgaged: true }; s = t(go(s, offer(1, { deeds: [39] }, { cash: 100 })), 'accept');
  assert.deepEqual([s.phase.k, actor(s)], ['transfer', 1]); const keep = t(s, 'keep'); assert.deepEqual([keep.players[1].cash, keep.deeds[39].mortgaged, actor(keep)], [1380, true, 0]);
  const lift = t(s, 'lift'); assert.deepEqual([lift.players[1].cash, lift.deeds[39].mortgaged], [1180, false]);
});
test('16 between turns: other players can ask for time to build or trade before the next roll', () => {
  let s = table(); const [a] = own(s, 2, 0); no(s, { t: 'call' }, 'already-turn', 0); s = go(s, { t: 'call' }, 2); assert.deepEqual([s.phase.k, actor(s)], ['between', 2]);
  s = go(s, { t: 'build', space: a }); assert.equal(actor(s), 2); no(s, { t: 'call' }, 'already-next', 2); s = t(s, 'done'); assert.deepEqual([s.phase.k, actor(s)], ['roll', 0]);
  s = land(s, 10); s = go(s, { t: 'call' }, 2); assert.equal(actor(s), 0, 'waits for the turn to end'); s = t(s, 'endTurn'); assert.equal(actor(s), 2); s = t(s, 'done'); assert.equal(actor(s), 1);
});
test('17 debts: you may sell, mortgage or trade to raise the money, and cannot give up while you still can', () => {
  let s = table(); own(s, 1, 7, HOTEL); s.players[0].cash = 1990; s.deeds[5].owner = 0; s = land(s, 39); assert.equal(s.phase.k, 'debt'); no(s, { t: 'giveUp' }, 'can-raise'); no(s, { t: 'roll' }, 'not-now');
  const sold = go(s, { t: 'mortgage', space: 5 }); assert.deepEqual([sold.phase.k, sold.players[0].cash], ['manage', 90]);
  no(s, offer(2, { deeds: [5] }, { cash: 5 }), 'trade-short'); s = t(go(s, offer(2, { deeds: [5] }, { cash: 300 })), 'accept'); assert.deepEqual([s.phase.k, s.players[0].cash], ['manage', 290]);
});
test('18 bankrupt to a player: they get everything, buildings go back at half price, and the next player rolls', () => {
  let s = table(); own(s, 1, 7, HOTEL); own(s, 0, 0, 1); s.players[0].cash = 100; s.deeds[5] = { owner: 0, level: 0, mortgaged: true }; const rich = s.players[1].cash;
  s = t(land(s, 39), 'giveUp'); assert.ok(s.players[0].out); assert.equal(s.players[1].cash, rich + 100 + 50); assert.deepEqual([s.deeds[1].owner, s.deeds[1].level, s.phase.k], [1, 0, 'transfer']); assert.equal(s.houses, 32);
  s = t(s, 'keep'); assert.deepEqual([s.turn, s.phase.k], [1, 'roll']);
});
test('18 bankrupt to the bank: each deed is auctioned, free of its mortgage', () => {
  let s = table(); s.players[0].cash = 20; s.deeds[1] = { owner: 0, level: 0, mortgaged: true }; s = t(land(s, 4), 'giveUp');
  assert.equal(s.phase.k, 'auction'); assert.equal(s.deeds[1].mortgaged, false); s = go(s, { t: 'bid', amount: minBid(0) }); s = t(s, 'pass'); assert.deepEqual([s.deeds[1].owner, s.turn, s.phase.k], [1, 1, 'roll']);
});
test('19 the last player left wins', () => {
  let s = table(2); s.players[0].cash = 20; s = t(land(s, 4), 'giveUp'); assert.deepEqual(s.phase, { k: 'over', winner: 1 }); assert.equal(options(s, 1).length, 0); no(s, { t: 'roll' }, 'over', 1);
});
test('20 surrender: everything goes back to the bank unowned, and the next player goes on', () => {
  let s = table(3); own(s, 0, 0, 3); s.deeds[5] = { owner: 0, level: 0, mortgaged: true }; const houses = s.houses, sum = s.deeds[1].level + s.deeds[3].level, rich = s.players[1].cash; s.players[0].passes = [0]; s.decks[0] = s.decks[0].filter(c => c !== PASS_CARD[0]); const cards = s.decks[0].length;
  s = go(s, { t: 'surrender' }, 0); for (const i of [1, 3, 5]) assert.deepEqual(s.deeds[i], { owner: -1, level: 0, mortgaged: false }); assert.deepEqual([s.houses, s.players[0].out, s.players[0].cash, s.players[1].cash, s.decks[0].length, s.turn, s.phase.k], [houses + sum, true, 0, rich, cards + 1, 1, 'roll']);
  // Out of turn, nothing else changes. With one left, that player wins.
  s = go(s, { t: 'surrender' }, 2); assert.deepEqual(s.phase, { k: 'over', winner: 1 }); no(s, { t: 'surrender' }, 'over', 1);
});
test('20 surrender never beats bankruptcy: pay while you can, otherwise whoever you owe gets everything', () => {
  let s = table(3); s.players[0].cash = 10; own(s, 1, 7, 0); s.deeds[5].owner = 0; s = land(s, 39); assert.equal(s.phase.k, 'debt'); no(s, { t: 'surrender' }, 'can-raise', 0); no(s, { t: 'surrender' }, 'finish-first', 2);
  s = table(3); s.players[0].cash = 10; own(s, 1, 7, HOTEL); s.deeds[5].owner = 0; s = land(s, 39); const rich = s.players[1].cash; s = go(s, { t: 'surrender' }, 0); assert.equal(s.deeds[5].owner, 1); assert.equal(s.players[1].cash, rich + 10); assert.ok(s.players[0].out);
  s = table(3); s.players[0].cash = 20; s.deeds[1] = { owner: 0, level: 0, mortgaged: true }; s = go(land(s, 4), { t: 'surrender' }, 0); assert.equal(s.phase.k, 'auction');
});
test('bad input from a client is refused, never crashes', () => {
  const s = table(); s.deeds[1].owner = 0;
  for (const a of [null, {}, { t: 'x' }, { t: 'build', space: '__proto__' }, { t: 'mortgage', space: 999 }, { t: 'mortgage', space: null }, { t: 'strip', group: 1.5 }, { t: 'offer', to: 1 }, { t: 'offer', to: 1, give: { cash: 1e99, deeds: 'x', passes: 0 }, get: {} }, { t: 'bid', amount: NaN }])
    assert.throws(() => apply(s, 0, a as unknown as Action), RuleError);
  assert.throws(() => apply(s, 1, { t: 'roll' }), /not-turn/); assert.throws(() => apply(s, -1, { t: 'call' }), RuleError); assert.throws(() => apply(s, 9, { t: 'call' }), RuleError); assert.equal(priceOf(999), 0);
});
test('a throw by hand counts, but no throw favours any number', () => {
  const s = table(), dice = (how: Throw | undefined, luck?: number) => apply(s, 0, { t: 'roll', how, luck }).state.dice, soft: Throw = { speed: 12, turn: 0, spin: 0, held: 300 }, hard: Throw = { speed: 100, turn: -35, spin: 80, held: 2100 };
  assert.deepEqual(dice(soft, 7), dice(soft, 7), 'the same throw with the same luck can be played back');
  // Alike throws land differently about 35 times in 36.
  let same = 0; for (let k = 0; k < 720; k++) if (dice({ ...soft, held: k }, 7).join() === dice({ ...soft, held: k + 1 }, 7).join()) same++; assert.ok(same < 45, `${same} of 720`);
  for (const how of [undefined, soft, hard]) {
    const n = Array(36).fill(0), rolls = 14400; for (let k = 0; k < rolls; k++) { const [a, b] = dice(how, Math.imul(k + 1, 0x6b43a9b5) >>> 0); n[(a - 1) * 6 + b - 1]++; }
    const odd = n.reduce((t, x) => t + (x - rolls / 36) ** 2 / (rolls / 36), 0); assert.ok(odd < 70, `chi-square ${odd.toFixed(1)}: ${n}`);
  }
  for (const how of [{ ...soft, speed: 101 }, { ...soft, turn: 0.5 }, { ...soft, spin: NaN }, { speed: 5 }, 'hard']) assert.throws(() => dice(how as Throw), /unknown/);
  assert.deepEqual(apply(s, 0, { t: 'roll', how: hard, luck: 3 }).events[0], { e: 'dice', p: 0, dice: dice(hard, 3), double: dice(hard, 3)[0] === dice(hard, 3)[1], how: hard });
});
