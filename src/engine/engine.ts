// Rules only. No clock, no Math.random, no DOM, no network, and no words: people read the design's wording for these codes.
// apply() never changes the state it is given, so (players, seed, actions) replays a whole game.
import {
  BOARD, CARDS, GO_PAY, GROUPS, HOTEL, HOTELS, HOUSES, JAIL, JAIL_FEE, MAX_PLAYERS, N, PASS_CARD, START_CASH, STATION_RENT, UTILITY_MULT,
  groupSpaces, priceOf, streetRent,
} from './board.ts';
import { int, mix, shuffle } from './rng.ts';
import type { Action, Event, Lot, Refusal, Side, State, Throw } from './types.ts';

export class RuleError extends Error {
  readonly code: Refusal;
  constructor(code: Refusal) { super(code); this.code = code; }
}
export const BID_START = 10;

export function newGame(count: number, seed: number): State {
  if (!Number.isInteger(count) || count < 2 || count > MAX_PLAYERS) throw new RuleError('player-count');
  const s: State = {
    rng: seed >>> 0,
    players: Array.from({ length: count }, () => ({ cash: START_CASH, pos: 0, out: false, jail: false, tries: 0, passes: [] })),
    deeds: {}, decks: [], houses: HOUSES, hotels: HOTELS,
    round: 1, turn: 0, doubles: 0, again: false, dice: [1, 1], offers: 0, debts: [], moveAfter: 0,
    transfers: [], sales: [], calls: [], called: [], back: null, phase: { k: 'roll' },
  };
  BOARD.forEach((_, i) => { if (priceOf(i)) s.deeds[i] = { owner: -1, level: 0, mortgaged: false }; });
  s.decks = CARDS.map(d => shuffle(s, d.map((_, i) => i)));
  // Everyone rolling for the highest total, with ties rolled again, gives each player the same chance.
  s.turn = int(s, count);
  return s;
}

// ---- Questions about a state (used by the UI and the computer players too) ----

export const deedsOf = (s: State, p: number) => Object.keys(s.deeds).map(Number).filter(i => s.deeds[i].owner === p);
export const alive = (s: State) => s.players.flatMap((p, i) => (p.out ? [] : [i]));
export const groupOf = (i: number) => { const b = BOARD[i]; return b?.kind === 'street' ? b.group : -1; };
export const ownsGroup = (s: State, p: number, g: number) => groupSpaces(g).every(i => s.deeds[i].owner === p);
const groupBuilt = (s: State, i: number) => groupOf(i) >= 0 && groupSpaces(groupOf(i)).some(j => s.deeds[j].level > 0);
export const mortgageValue = (i: number) => Math.floor(priceOf(i) / 2);
/** The bank's 10%, rounded up to a whole pound. Worked out in whole numbers so no fraction creeps in. */
export const interest = (i: number) => Math.ceil(mortgageValue(i) / 10);
export const unmortgageCost = (i: number) => mortgageValue(i) + interest(i);
export const houseCost = (i: number) => GROUPS[groupOf(i)]?.house ?? 0;
export const lotStock = (s: State, lot: Lot) => (lot === 'hotel' ? s.hotels : s.houses);
export const minBid = (bid: number) => (bid ? bid + 1 : BID_START);

export function rent(s: State, i: number, diceSum = s.dice[0] + s.dice[1]): number {
  const d = s.deeds[i], b = BOARD[i];
  if (!d || d.owner < 0 || d.mortgaged) return 0;
  if (b.kind === 'street') return streetRent(i, d.level) * (d.level === 0 && ownsGroup(s, d.owner, b.group) ? 2 : 1);
  const count = deedsOf(s, d.owner).filter(j => BOARD[j].kind === b.kind).length;
  return b.kind === 'station' ? STATION_RENT[count] : UTILITY_MULT[count] * diceSum;
}
/** Cash, deeds at price (half if mortgaged) and buildings at cost. For the scoreboard only. */
export function worth(s: State, p: number): number {
  if (s.players[p].out) return 0;
  return deedsOf(s, p).reduce((sum, i) =>
    sum + (s.deeds[i].mortgaged ? mortgageValue(i) : priceOf(i)) + s.deeds[i].level * houseCost(i), s.players[p].cash);
}
/** The most cash a player could raise from the bank by selling every building and mortgaging every deed. */
export function raisable(s: State, p: number): number {
  return deedsOf(s, p).reduce((sum, i) =>
    sum + (s.deeds[i].mortgaged ? 0 : mortgageValue(i)) + (houseCost(i) / 2) * s.deeds[i].level, s.players[p].cash);
}
export function actor(s: State): number {
  switch (s.phase.k) {
    case 'over': return -1;
    case 'auction': case 'claim': case 'place': case 'transfer': case 'between': return s.phase.act;
    case 'debt': return s.debts[0].from;
    case 'trade': return s.phase.to;
    default: return s.turn;
  }
}

/** Why a building cannot go here, leaving aside money and whose turn it is. */
function siteError(s: State, p: number, i: number): Refusal | null {
  const d = s.deeds[i], g = groupOf(i);
  if (!d || d.owner !== p) return 'not-owner';
  if (g < 0) return 'streets-only';
  const all = groupSpaces(g).map(j => s.deeds[j]);
  if (!all.every(x => x.owner === p)) return 'need-group';
  if (all.some(x => x.mortgaged)) return 'group-mortgaged';
  if (d.level >= HOTEL) return 'has-hotel';
  return all.some(x => x.level < d.level) ? 'build-evenly' : null;
}
const lotAt = (s: State, i: number): Lot => (s.deeds[i].level === HOTEL - 1 ? 'hotel' : 'house');
export const sites = (s: State, p: number, lot: Lot) => deedsOf(s, p).filter(i => siteError(s, p, i) === null && lotAt(s, i) === lot);
/** How many of this building a player could use and pay for. */
function demand(s: State, p: number, lot: Lot): number {
  const groups = new Set(sites(s, p, lot).map(groupOf));
  let n = 0;
  for (const g of groups) for (const i of groupSpaces(g)) n += lot === 'house' ? Math.max(0, HOTEL - 1 - s.deeds[i].level) : +(s.deeds[i].level === HOTEL - 1);
  const cheapest = Math.min(...[...groups].map(g => GROUPS[g].house));
  return groups.size ? Math.min(n, Math.floor(s.players[p].cash / cheapest)) : 0;
}

const isInt = (n: unknown): n is number => typeof n === 'number' && Number.isSafeInteger(n);
function sideError(s: State, p: number, side: Side, which: 'give' | 'get'): Refusal | null {
  if (!side || !isInt(side.cash) || side.cash < 0 || !isInt(side.passes) || side.passes < 0 || !Array.isArray(side.deeds)) return 'bad-offer';
  const who = s.players[p];
  if (side.cash > who.cash) return `${which}-cash`;
  if (side.passes > who.passes.length) return `${which}-pass`;
  if (new Set(side.deeds).size !== side.deeds.length) return 'bad-offer';
  for (const i of side.deeds) {
    if (!isInt(i) || s.deeds[i]?.owner !== p) return `${which}-deed`;
    if (groupBuilt(s, i)) return 'trade-buildings';
  }
  return null;
}
function tradeError(s: State, from: number, to: number, give: Side, get: Side): Refusal | null {
  const err = sideError(s, from, give, 'give') ?? sideError(s, to, get, 'get');
  if (err) return err;
  const empty = (x: Side) => !x.cash && !x.passes && !x.deeds.length;
  if (empty(give) || empty(get)) return 'both-give';
  const due = (x: Side) => x.deeds.reduce((t, i) => t + (s.deeds[i].mortgaged ? interest(i) : 0), 0);
  for (const [p, out, inn, which] of [[from, give, get, 'give'], [to, get, give, 'get']] as const)
    if (s.players[p].cash - out.cash + inn.cash < due(inn)) return `${which}-interest`;
  const owed = s.debts[0];
  if (owed?.from === from) {
    // Someone raising money may deal, but only if the deal lets them pay in full.
    const after: State = JSON.parse(JSON.stringify(s)); hand(after, from, to, give); hand(after, to, from, get);
    if (raisable(after, from) - due(get) < owed.amount) return 'trade-short';
  }
  return null;
}

const within = (n: unknown, a: number, b: number) => isInt(n) && n >= a && n <= b;
const OWN_TIME = ['roll', 'manage', 'between'];
/** Why an action is not allowed right now, or null if it is. Every rule check lives here. */
export function check(s: State, p: number, a: Action): Refusal | null {
  const ph = s.phase, k = ph.k;
  if (k === 'over') return 'over';
  const me = s.players[p];
  if (a?.t === 'call') {
    if (!me || me.out) return 'out';
    if (p === s.turn) return 'already-turn';
    // One go between each pair of turns, so nobody can hold the next roll up for ever.
    return s.calls.includes(p) || (k === 'between' && s.called.includes(p)) ? 'already-next' : null;
  }
  if (a?.t === 'surrender') {
    if (!me || me.out) return 'out';
    // Any time, as long as nobody is in the middle of an auction, a trade or someone else's payment.
    if (['roll', 'manage', 'buy', 'between'].includes(k)) return null;
    // Bankruptcy comes first: whoever owes money pays it if they can, and otherwise goes bankrupt as usual.
    return k !== 'debt' || s.debts[0].from !== p ? 'finish-first' : raisable(s, p) >= s.debts[0].amount ? 'can-raise' : null;
  }
  // Nobody has to wait for their go to leave an auction. Whoever leads has made a bid, and stands by it.
  if (a?.t === 'leave') return ph.k !== 'auction' ? 'not-now' : !me || !ph.who.includes(p) || me.out ? 'out-of-auction' : ph.leader === p ? 'leading' : null;
  if (p !== actor(s)) return 'not-turn';
  const wrong = 'not-now';
  switch (a?.t) {
    case 'roll': return k !== 'roll' ? wrong : a.how && !(within(a.how.speed, 0, 100) && within(a.how.turn, -180, 180) && within(a.how.spin, -100, 100) && within(a.how.held, 0, 9999)) ? 'unknown' : null;
    case 'payFine': return k !== 'roll' || !me.jail ? wrong : me.cash < JAIL_FEE ? 'no-money' : null;
    case 'usePass': return k !== 'roll' || !me.jail ? wrong : me.passes.length ? null : 'no-pass';
    case 'buy': return ph.k !== 'buy' ? wrong : me.cash < priceOf(ph.space) ? 'no-money' : null;
    case 'decline': return k === 'buy' ? null : wrong;
    case 'bid':
      if (ph.k !== 'auction') return wrong;
      if (!isInt(a.amount) || a.amount < minBid(ph.bid)) return 'bid-low';
      return a.amount > me.cash ? 'no-money' : null;
    case 'pass': return k === 'auction' ? null : wrong;
    case 'want': case 'skip': return k === 'claim' ? null : wrong;
    case 'place': return ph.k !== 'place' ? wrong : sites(s, p, ph.lot).includes(a.space) ? null : 'cannot-place';
    case 'accept': return ph.k !== 'trade' ? wrong : tradeError(s, ph.from, ph.to, ph.give, ph.get);
    case 'reject': return k === 'trade' ? null : wrong;
    case 'keep': return k === 'transfer' ? null : wrong;
    case 'lift': return ph.k !== 'transfer' ? wrong : me.cash < unmortgageCost(ph.space) ? 'no-money' : null;
    case 'endTurn': return k === 'manage' ? null : wrong;
    case 'done': return k === 'between' ? null : wrong;
    case 'giveUp': return k !== 'debt' ? wrong : raisable(s, p) >= s.debts[0].amount ? 'can-raise' : null;
    case 'build': {
      if (!OWN_TIME.includes(k)) return wrong;
      const err = siteError(s, p, a.space);
      if (err) return err;
      const lot = lotAt(s, a.space);
      if (lotStock(s, lot) < 1) return lot === 'hotel' ? 'no-hotels' : 'no-houses';
      return me.cash < houseCost(a.space) ? 'no-money' : null;
    }
    case 'unmortgage': {
      if (!OWN_TIME.includes(k)) return wrong;
      const d = s.deeds[a.space];
      if (!d || d.owner !== p) return 'not-owner';
      if (!d.mortgaged) return 'not-mortgaged';
      return me.cash < unmortgageCost(a.space) ? 'no-money' : null;
    }
    case 'sell': case 'mortgage': case 'strip': {
      if (!OWN_TIME.includes(k) && k !== 'buy' && k !== 'debt' && !(ph.k === 'auction' && ph.lot === 'deed')) return wrong;
      if (a.t === 'strip') {
        if (!isInt(a.group) || !GROUPS[a.group]) return 'no-group';
        const all = groupSpaces(a.group).map(i => s.deeds[i]);
        return all[0].owner !== p || !all.some(d => d.level === HOTEL) || s.houses >= HOTEL - 1 ? 'sell-singly' : null;
      }
      const d = s.deeds[a.space];
      if (!d || d.owner !== p) return 'not-owner';
      if (a.t === 'mortgage') return d.mortgaged ? 'already-mortgaged' : groupBuilt(s, a.space) ? 'sell-first' : null;
      if (d.level < 1) return 'nothing-to-sell';
      if (groupSpaces(groupOf(a.space)).some(i => s.deeds[i].level > d.level)) return 'sell-evenly';
      return d.level === HOTEL && s.houses < HOTEL - 1 ? 'few-houses' : null;
    }
    case 'offer':
      if (!OWN_TIME.includes(k) && k !== 'buy' && k !== 'debt') return wrong;
      if (!isInt(a.to) || a.to === p || !s.players[a.to] || s.players[a.to].out) return 'pick-player';
      return tradeError(s, p, a.to, a.give, a.get);
    default: return 'unknown';
  }
}

/** Every allowed action for the player to act, except trade offers, which are open-ended. Bids are listed at the minimum only. */
export function options(s: State, p: number): Action[] {
  if (p < 0 || p !== actor(s)) return [];
  const all: Action[] = (['roll', 'payFine', 'usePass', 'buy', 'decline', 'pass', 'leave', 'want', 'skip', 'accept', 'reject', 'keep', 'lift', 'endTurn', 'giveUp', 'done'] as const).map(t => ({ t }));
  if (s.phase.k === 'auction') all.push({ t: 'bid', amount: minBid(s.phase.bid) });
  for (const space of deedsOf(s, p)) for (const t of ['build', 'sell', 'mortgage', 'unmortgage', 'place'] as const) all.push({ t, space });
  GROUPS.forEach((_, group) => all.push({ t: 'strip', group }));
  return all.filter(a => check(s, p, a) === null);
}

// ---- Playing an action ----

export function apply(prev: State, p: number, a: Action): { state: State; events: Event[] } {
  const err = check(prev, p, a);
  if (err) throw new RuleError(err);
  const s: State = JSON.parse(JSON.stringify(prev));
  const ev: Event[] = [];
  const me = s.players[p], ph = s.phase;
  switch (a.t) {
    case 'call': {
      s.calls.push(p); ev.push({ e: 'call', p });
      // Nobody has rolled yet, so this already is the time between turns.
      if (ph.k === 'roll' && !s.doubles && !s.again && !s.called.includes(p)) between(s, ev);
      break;
    }
    case 'done': between(s, ev); break;
    case 'roll':
      if (a.luck !== undefined || a.how) s.rng = mix(s.rng, a.luck ?? 0, ...(a.how ? [a.how.speed, a.how.turn, a.how.spin, a.how.held] : []));
      roll(s, ev, a.how); break;
    case 'payFine':
      me.cash -= JAIL_FEE; me.jail = false; me.tries = 0;
      ev.push({ e: 'pay', from: p, to: -1, amount: JAIL_FEE, why: 'fine' }, { e: 'free', p, how: 'fine' }); break;
    case 'usePass': returnPass(s, me.passes.shift()!); me.jail = false; me.tries = 0; ev.push({ e: 'free', p, how: 'card' }); break;
    case 'buy': {
      const { space } = ph as { space: number };
      me.cash -= priceOf(space); s.deeds[space].owner = p;
      ev.push({ e: 'deed', p, space, price: priceOf(space), how: 'bought' }); proceed(s, ev); break;
    }
    case 'decline': startAuction(s, ev, 'deed', (ph as { space: number }).space, alive(s), nextAlive(s, p)); break;
    case 'bid':
      if (ph.k !== 'auction') break;
      // A new bid reopens the bidding to everyone, as it would round a table.
      ph.bid = a.amount; ph.leader = p; ph.passed = []; ev.push({ e: 'bid', p, amount: a.amount }); advanceAuction(s, ev); break;
    case 'pass':
      if (ph.k !== 'auction') break;
      ph.passed.push(p); ev.push({ e: 'pass', p }); advanceAuction(s, ev); break;
    case 'leave':
      if (ph.k !== 'auction') break;
      ph.who = ph.who.filter(q => q !== p); ev.push({ e: 'leave', p }); if (ph.act === p) advanceAuction(s, ev); break;
    case 'build': {
      const lot = lotAt(s, a.space);
      const rivals = Array.from(s.players, (_, k) => (p + k) % s.players.length).filter(q => q !== p && !s.players[q].out && demand(s, q, lot) > 0);
      s.back = ph;
      if (1 + rivals.reduce((t, q) => t + demand(s, q, lot), 0) > lotStock(s, lot) && rivals.length) {
        s.phase = { k: 'claim', lot, space: a.space, by: p, act: rivals[0], ask: rivals.slice(1), want: [] };
        ev.push({ e: 'claim', p, lot }); break;
      }
      build(s, ev, p, a.space, houseCost(a.space)); proceed(s, ev); break;
    }
    case 'want': case 'skip': {
      if (ph.k !== 'claim') break;
      if (a.t === 'want') { ph.want.push(p); ev.push({ e: 'want', p, lot: ph.lot }); }
      if (ph.ask.length) { ph.act = ph.ask.shift()!; break; }
      if (ph.want.length) { startAuction(s, ev, ph.lot, ph.space, [ph.by, ...ph.want], ph.by); break; }
      build(s, ev, ph.by, ph.space, houseCost(ph.space)); proceed(s, ev); break;
    }
    case 'place': build(s, ev, p, a.space, 0); proceed(s, ev); break;
    case 'sell': {
      const d = s.deeds[a.space];
      if (d.level-- === HOTEL) { s.hotels++; s.houses -= HOTEL - 1; } else s.houses++;
      me.cash += houseCost(a.space) / 2;
      ev.push({ e: 'sell', p, space: a.space }); break;
    }
    case 'strip': breakHotels(s, p, a.group); ev.push({ e: 'strip', p, group: a.group }); break;
    case 'mortgage': s.deeds[a.space].mortgaged = true; me.cash += mortgageValue(a.space); ev.push({ e: 'mortgage', p, space: a.space }); break;
    case 'unmortgage': s.deeds[a.space].mortgaged = false; me.cash -= unmortgageCost(a.space); ev.push({ e: 'unmortgage', p, space: a.space }); break;
    case 'offer':
      s.offers++; s.back = ph.k === 'debt' ? null : ph;
      s.phase = { k: 'trade', from: p, to: a.to, give: cleanSide(a.give), get: cleanSide(a.get) };
      ev.push({ e: 'offer', from: p, to: a.to }); break;
    case 'accept': case 'reject': {
      if (ph.k !== 'trade') break;
      const { from, to, give, get } = ph;
      if (a.t === 'accept') {
        for (const [q, x] of [[to, give], [from, get]] as const) for (const space of x.deeds) if (s.deeds[space].mortgaged) s.transfers.push({ p: q, space });
        hand(s, from, to, give); hand(s, to, from, get);
      }
      ev.push({ e: a.t === 'accept' ? 'traded' : 'refused', from, to }); proceed(s, ev); break;
    }
    case 'keep': case 'lift': {
      const { space } = s.transfers.shift()!;
      if (a.t === 'keep') s.debts.unshift({ from: p, to: -1, amount: interest(space), why: 'mortgage', space });
      else { s.deeds[space].mortgaged = false; me.cash -= unmortgageCost(space); ev.push({ e: 'unmortgage', p, space }); }
      proceed(s, ev); break;
    }
    case 'giveUp': bankrupt(s, ev); proceed(s, ev); break;
    case 'surrender':
      if (ph.k === 'debt') { bankrupt(s, ev); proceed(s, ev); break; }
      surrender(s, ev, p);
      if (s.phase.k === 'over') break;
      if (p === s.turn) { s.back = null; proceed(s, ev); } else if (ph.k === 'between' && ph.act === p) between(s, ev);
      break;
    case 'endTurn': nextTurn(s, ev); break;
  }
  // Selling or mortgaging may have raised enough to pay what is owed.
  if (ph.k === 'debt' && (a.t === 'sell' || a.t === 'strip' || a.t === 'mortgage')) proceed(s, ev);
  return { state: s, events: ev };
}

const cleanSide = (x: Side): Side => ({ cash: x.cash, passes: x.passes, deeds: x.deeds.slice() });
function hand(s: State, from: number, to: number, side: Side) {
  s.players[from].cash -= side.cash; s.players[to].cash += side.cash;
  s.players[to].passes.push(...s.players[from].passes.splice(0, side.passes));
  for (const i of side.deeds) s.deeds[i].owner = to;
}
/** A used get-out-of-jail card goes to the bottom of its own deck. */
const returnPass = (s: State, deck: number) => { s.decks[deck].push(PASS_CARD[deck]); };
function build(s: State, ev: Event[], p: number, space: number, price: number) {
  const d = s.deeds[space];
  s.players[p].cash -= price;
  if (++d.level === HOTEL) { s.hotels--; s.houses += HOTEL - 1; } else s.houses--;
  ev.push({ e: 'build', p, space });
}
/** The bank cannot swap a hotel for four houses, so the group comes down, evenly, to as many houses as there are. */
function breakHotels(s: State, p: number, group: number) {
  const sp = groupSpaces(group), before = sp.reduce((t, i) => t + s.deeds[i].level, 0);
  for (const i of sp) { if (s.deeds[i].level === HOTEL) s.hotels++; else s.houses += s.deeds[i].level; }
  const total = s.houses;
  sp.forEach((i, k) => { s.deeds[i].level = Math.floor((total + k) / sp.length); });
  s.houses = 0;
  s.players[p].cash += (before - total) * (GROUPS[group].house / 2);
}
function nextAlive(s: State, from: number): number {
  for (let k = 1; k <= s.players.length; k++) { const i = (from + k) % s.players.length; if (!s.players[i].out) return i; }
  return -1;
}

const throwDice = (s: State): [number, number] => [int(s, 6) + 1, int(s, 6) + 1];
function roll(s: State, ev: Event[], how?: Throw) {
  const p = s.turn, me = s.players[p], dice = throwDice(s);
  const double = dice[0] === dice[1], sum = dice[0] + dice[1];
  s.dice = dice; s.again = false;
  ev.push({ e: 'dice', p, dice, double, ...(how && { how }) });
  if (me.jail) {
    if (double) { me.jail = false; me.tries = 0; ev.push({ e: 'free', p, how: 'doubles' }); walk(s, ev, sum); return; }
    if (++me.tries < 3) { ev.push({ e: 'stay', p }); s.phase = { k: 'manage' }; return; }
    // Third miss: the fine must be paid, and only then does the token move.
    me.jail = false; me.tries = 0; ev.push({ e: 'free', p, how: 'fine' });
    s.moveAfter = sum; s.debts.push({ from: p, to: -1, amount: JAIL_FEE, why: 'fine' }); proceed(s, ev); return;
  }
  if (double && ++s.doubles === 3) { toJail(s, ev); proceed(s, ev); return; }
  s.again = double;
  walk(s, ev, sum);
}
function toJail(s: State, ev: Event[]) {
  const me = s.players[s.turn];
  ev.push({ e: 'move', p: s.turn, from: me.pos, to: JAIL, how: 'jail' });
  me.pos = JAIL; me.jail = true; me.tries = 0; s.again = false;
}
function walk(s: State, ev: Event[], steps: number, card = false) {
  const me = s.players[s.turn], from = me.pos;
  me.pos = (from + steps) % N;
  ev.push({ e: 'move', p: s.turn, from, to: me.pos, how: 'walk' });
  if (from + steps >= N) { me.cash += GO_PAY; ev.push({ e: 'pay', from: -1, to: s.turn, amount: GO_PAY, why: 'go' }); }
  land(s, ev, card);
}
/** `card` is true when a "next station" or "next utility" card brought the player here. */
function land(s: State, ev: Event[], card = false) {
  const p = s.turn, me = s.players[p], b = BOARD[me.pos], d = s.deeds[me.pos];
  if (d) {
    if (d.owner < 0) { s.phase = { k: 'buy', space: me.pos }; return; }
    if (d.owner !== p && !d.mortgaged) {
      let due: number;
      if (card && b.kind === 'utility') {
        s.dice = throwDice(s); ev.push({ e: 'dice', p, dice: s.dice, double: false });
        due = 10 * (s.dice[0] + s.dice[1]);
      } else due = rent(s, me.pos) * (card ? 2 : 1);
      s.debts.push({ from: p, to: d.owner, amount: due, why: 'rent', space: me.pos });
    }
  } else if (b.kind === 'tax') s.debts.push({ from: p, to: -1, amount: b.amount, why: 'tax', space: me.pos });
  else if (b.kind === 'gotojail') toJail(s, ev);
  else if (b.kind === 'card') { drawCard(s, ev, b.deck); return; }
  proceed(s, ev);
}
function drawCard(s: State, ev: Event[], deck: number) {
  const p = s.turn, me = s.players[p], id = s.decks[deck].shift()!, fx = CARDS[deck][id];
  if (fx.k === 'pass') me.passes.push(deck); else s.decks[deck].push(id);
  ev.push({ e: 'card', p, deck, card: id });
  const others = alive(s).filter(i => i !== p), why = 'card';
  switch (fx.k) {
    case 'goto': walk(s, ev, (fx.to - me.pos + N) % N); return;
    case 'station': case 'utility': { let n = 1; while (BOARD[(me.pos + n) % N].kind !== fx.k) n++; walk(s, ev, n, true); return; }
    case 'back': {
      const from = me.pos; me.pos = (from - fx.n + N) % N;
      ev.push({ e: 'move', p, from, to: me.pos, how: 'back' }); land(s, ev); return;
    }
    case 'jail': toJail(s, ev); break;
    case 'pass': break;
    case 'gain': me.cash += fx.n; ev.push({ e: 'pay', from: -1, to: p, amount: fx.n, why }); break;
    case 'pay': s.debts.push({ from: p, to: -1, amount: fx.n, why }); break;
    case 'fromEach': others.forEach(i => s.debts.push({ from: i, to: p, amount: fx.n, why })); break;
    case 'toEach': others.forEach(i => s.debts.push({ from: p, to: i, amount: fx.n, why })); break;
    case 'repairs': {
      const n = deedsOf(s, p).reduce((t, i) => t + (s.deeds[i].level === HOTEL ? fx.hotel : s.deeds[i].level * fx.house), 0);
      if (n) s.debts.push({ from: p, to: -1, amount: n, why: 'repairs' }); break;
    }
  }
  proceed(s, ev);
}

/** Deals with everything outstanding, in order, stopping whenever a player has to decide something. */
function proceed(s: State, ev: Event[]) {
  if (s.phase.k === 'over') return;
  while (s.debts.length) {
    const d = s.debts[0], from = s.players[d.from];
    if (from.cash < d.amount) {
      if (s.phase.k !== 'debt') ev.push({ e: 'owe', p: d.from, amount: d.amount, why: d.why, space: d.space });
      s.phase = { k: 'debt' }; return;
    }
    from.cash -= d.amount;
    if (d.to >= 0) s.players[d.to].cash += d.amount;
    ev.push({ e: 'pay', from: d.from, to: d.to, amount: d.amount, why: d.why, space: d.space });
    s.debts.shift();
  }
  if (s.transfers.length) { const { p, space } = s.transfers[0]; s.phase = { k: 'transfer', act: p, space }; return; }
  if (s.sales.length) { startAuction(s, ev, 'deed', s.sales.shift()!, alive(s), nextAlive(s, s.turn)); return; }
  if (s.players[s.turn].out) { nextTurn(s, ev); return; }
  if (s.moveAfter) { const n = s.moveAfter; s.moveAfter = 0; walk(s, ev, n); return; }
  s.phase = s.back ?? { k: s.again ? 'roll' : 'manage' };
  s.back = null;
}
/** The player at the head of the debt queue is out. Everything goes to whoever they owed. */
function bankrupt(s: State, ev: Event[]) {
  const { from: p, to } = s.debts[0], me = s.players[p];
  for (const i of deedsOf(s, p)) {
    const d = s.deeds[i];
    if (d.level === HOTEL) s.hotels++; else s.houses += d.level;
    me.cash += d.level * (houseCost(i) / 2);
    if (to >= 0) { s.deeds[i] = { owner: to, level: 0, mortgaged: d.mortgaged }; if (d.mortgaged) s.transfers.push({ p: to, space: i }); }
    else { s.deeds[i] = { owner: -1, level: 0, mortgaged: false }; s.sales.push(i); }
  }
  if (to >= 0) { s.players[to].cash += me.cash; s.players[to].passes.push(...me.passes); } else me.passes.forEach(d => returnPass(s, d));
  ev.push({ e: 'out', p, to });
  remove(s, ev, p);
}
/** Everything goes back to the bank, for sale again to whoever lands on it. */
function surrender(s: State, ev: Event[], p: number) {
  for (const i of deedsOf(s, p)) {
    if (s.deeds[i].level === HOTEL) s.hotels++; else s.houses += s.deeds[i].level;
    s.deeds[i] = { owner: -1, level: 0, mortgaged: false };
  }
  s.players[p].passes.forEach(d => returnPass(s, d));
  ev.push({ e: 'quit', p });
  remove(s, ev, p);
}
/** Takes a player out, and ends the game when only one is left. */
function remove(s: State, ev: Event[], p: number) {
  Object.assign(s.players[p], { cash: 0, passes: [], out: true, jail: false, tries: 0 });
  s.debts = s.debts.filter(d => d.from !== p);
  s.transfers = s.transfers.filter(t => t.p !== p);
  s.calls = s.calls.filter(c => c !== p);
  if (p === s.turn) s.moveAfter = 0;
  const left = alive(s);
  if (left.length < 2) {
    Object.assign(s, { debts: [], transfers: [], sales: [], calls: [], back: null });
    s.phase = { k: 'over', winner: left[0] }; ev.push({ e: 'over', winner: left[0] });
  }
}

function startAuction(s: State, ev: Event[], lot: Lot, space: number, who: number[], first: number) {
  s.phase = { k: 'auction', lot, space, bid: 0, leader: -1, act: first, passed: [], who };
  ev.push({ e: 'auction', lot, space });
}
/** Where a player stands in the auction: leading, choosing now, still in, sitting this round out, unable to go higher, or out of it for good. */
export type Bidding = 'leads' | 'now' | 'in' | 'passed' | 'short' | 'out';
export function bidding(s: State, q: number): Bidding | null {
  const ph = s.phase; if (ph.k !== 'auction') return null;
  if (!ph.who.includes(q) || s.players[q].out) return 'out';
  if (ph.leader === q) return 'leads';
  if (ph.passed.includes(q)) return 'passed';
  if (ph.act === q) return 'now';
  return (ph.lot === 'deed' ? raisable(s, q) : s.players[q].cash) >= minBid(ph.bid) ? 'in' : 'short';
}
/** Finds the next player who might bid. When everyone else has passed since the last bid, the lot is sold. */
function advanceAuction(s: State, ev: Event[]) {
  if (s.phase.k !== 'auction') return;
  const ph = s.phase, { lot, space, leader, bid } = ph, n = s.players.length;
  for (let k = 1; k <= n; k++) { const q = (ph.act + k) % n; if (bidding(s, q) === 'in') { ph.act = q; return; } }
  if (leader < 0) ev.push({ e: 'unsold', lot, space });
  else {
    s.players[leader].cash -= bid;
    if (lot === 'deed') { s.deeds[space].owner = leader; ev.push({ e: 'deed', p: leader, space, price: bid, how: 'auction' }); }
    else {
      ev.push({ e: 'won', p: leader, lot, price: bid });
      const at = sites(s, leader, lot);
      if (at.includes(space) || at.length === 1) build(s, ev, leader, at.includes(space) ? space : at[0], 0);
      else { s.phase = { k: 'place', lot, act: leader }; return; }
    }
  }
  proceed(s, ev);
}
function nextTurn(s: State, ev: Event[]) {
  const next = nextAlive(s, s.turn);
  if (next <= s.turn) s.round++;
  Object.assign(s, { turn: next, doubles: 0, again: false, offers: 0, called: [], back: null });
  ev.push({ e: 'turn', p: next });
  between(s, ev);
}
/** Gives each player who asked their time between turns, then lets the next player roll. */
function between(s: State, ev: Event[]) {
  while (s.calls.length) {
    const act = s.calls.shift()!;
    if (act === s.turn || s.players[act].out) continue;
    s.called.push(act); s.phase = { k: 'between', act }; ev.push({ e: 'between', p: act }); return;
  }
  s.phase = { k: 'roll' };
}
