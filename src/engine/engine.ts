// Rules only. No clock, no Math.random, no DOM, no network.
// apply() never changes the state it is given, so (seed, config, names, actions) replays a whole game.
import {
  BEACONS, BEACON_LEVEL, BOARD, CARDS, DISTRICTS, FERRY_TOLL, FOG, LANTERNS, N, PILOT_FEE, WAGE, WORKS_MULT,
  districtSpaces, pierToll, priceOf,
} from './board.ts';
import { int, shuffle } from './rng.ts';
import { DEFAULT_CONFIG, type Action, type Config, type Event, type Side, type State } from './types.ts';

export class RuleError extends Error {}
const MAX_OFFERS = 3;
export const BID_STEP = 10;

export function newGame(names: string[], seed: number, config: Partial<Config> = {}): State {
  if (names.length < 2 || names.length > 6) throw new RuleError('The game needs 2 to 6 captains');
  const cfg = { ...DEFAULT_CONFIG, ...config };
  const s: State = {
    config: cfg, rng: seed >>> 0,
    players: names.map(name => ({ name, cash: cfg.startCash, pos: 0, out: false, fog: false, fogTries: 0, flares: 0 })),
    deeds: {}, deck: [], discard: [], pot: 0, lanterns: LANTERNS, beacons: BEACONS,
    round: 1, turn: 0, doubles: 0, again: false, dice: [1, 1], offers: 0, debts: [], moveAfter: 0, phase: { k: 'roll' },
  };
  BOARD.forEach((_, i) => { if (priceOf(i)) s.deeds[i] = { owner: -1, level: 0, pawned: false }; });
  s.deck = shuffle(s, CARDS.map((_, i) => i));
  s.turn = int(s, names.length);
  names.forEach((_, k) => { s.players[(s.turn + k) % names.length].cash += cfg.lateBonus * k; });
  const deal = shuffle(s, Object.keys(s.deeds).map(Number));
  names.forEach((_, p) => { for (let k = 0; k < cfg.dealt; k++) s.deeds[deal.pop()!].owner = p; });
  return s;
}

// ---- Questions about a state (used by the UI and the computer players too) ----

export const deedsOf = (s: State, p: number) => Object.keys(s.deeds).map(Number).filter(i => s.deeds[i].owner === p);
export const alive = (s: State) => s.players.flatMap((p, i) => (p.out ? [] : [i]));
export const tideLevel = (s: State) => (s.config.tideEvery ? Math.floor((s.round - 1) / s.config.tideEvery) : 0);
export const districtOf = (i: number) => { const b = BOARD[i]; return b?.kind === 'pier' ? b.district : -1; };
export const ownsDistrict = (s: State, p: number, d: number) => districtSpaces(d).every(i => s.deeds[i].owner === p);
const districtLit = (s: State, i: number) => districtOf(i) >= 0 && districtSpaces(districtOf(i)).some(j => s.deeds[j].level > 0);
export const pawnValue = (i: number) => Math.floor(priceOf(i) / 2);
export const redeemCost = (i: number) => Math.ceil(pawnValue(i) * 1.1);
export const lanternCost = (i: number) => DISTRICTS[districtOf(i)]?.lantern ?? 0;

export function toll(s: State, i: number, diceSum = s.dice[0] + s.dice[1]): number {
  const d = s.deeds[i], b = BOARD[i];
  if (!d || d.owner < 0 || d.pawned) return 0;
  let base = 0;
  if (b.kind === 'pier') base = pierToll(b.price, d.level) * (d.level === 0 && ownsDistrict(s, d.owner, b.district) ? 2 : 1);
  else {
    const count = deedsOf(s, d.owner).filter(j => BOARD[j].kind === b.kind).length;
    base = b.kind === 'ferry' ? FERRY_TOLL[count] : WORKS_MULT[count] * diceSum;
  }
  return Math.round(base * (1 + 0.25 * tideLevel(s)));
}
export function fortune(s: State, p: number): number {
  if (s.players[p].out) return 0;
  return deedsOf(s, p).reduce((sum, i) =>
    sum + (s.deeds[i].pawned ? pawnValue(i) : priceOf(i)) + s.deeds[i].level * lanternCost(i), s.players[p].cash);
}
/** The most cash a player could raise by selling every light and pawning every deed. */
export function raisable(s: State, p: number): number {
  return deedsOf(s, p).reduce((sum, i) =>
    sum + (s.deeds[i].pawned ? 0 : pawnValue(i)) + Math.floor(lanternCost(i) / 2) * s.deeds[i].level, s.players[p].cash);
}
export function actor(s: State): number {
  switch (s.phase.k) {
    case 'over': return -1;
    case 'auction': return s.phase.act;
    case 'debt': return s.debts[0].from;
    case 'trade': return s.phase.to;
    default: return s.turn;
  }
}

const isInt = (n: unknown): n is number => typeof n === 'number' && Number.isSafeInteger(n);
function checkSide(s: State, p: number, side: Side): string | null {
  if (!side || !isInt(side.cash) || side.cash < 0 || !isInt(side.flares) || side.flares < 0 || !Array.isArray(side.deeds)) return 'That offer is not valid';
  const who = s.players[p];
  if (side.cash > who.cash) return `${who.name} does not have that much`;
  if (side.flares > who.flares) return `${who.name} does not have that flare`;
  if (new Set(side.deeds).size !== side.deeds.length) return 'That offer is not valid';
  for (const i of side.deeds) {
    if (!isInt(i) || s.deeds[i]?.owner !== p) return `${who.name} does not own that`;
    if (districtLit(s, i)) return 'Sell the lights in that district before trading it';
  }
  return null;
}

/** Why an action is not allowed right now, or null if it is. Every rule check lives here. */
export function check(s: State, p: number, a: Action): string | null {
  const k = s.phase.k;
  if (k === 'over') return 'The game has finished';
  if (p !== actor(s)) return 'It is not your turn';
  const me = s.players[p];
  const wrong = 'You cannot do that now';
  switch (a?.t) {
    case 'roll': return k === 'roll' ? null : wrong;
    case 'payPilot':
      return k !== 'roll' || !me.fog ? wrong : me.cash < PILOT_FEE ? 'You cannot afford the pilot' : null;
    case 'useFlare': return k !== 'roll' || !me.fog ? wrong : me.flares < 1 ? 'You have no flare' : null;
    case 'buy': return s.phase.k !== 'buy' ? wrong : me.cash < priceOf(s.phase.space) ? 'You need more coins' : null;
    case 'decline': return k === 'buy' ? null : wrong;
    case 'bid':
      if (s.phase.k !== 'auction') return wrong;
      if (!isInt(a.amount) || a.amount < s.phase.bid + BID_STEP) return `Bid at least ${s.phase.bid + BID_STEP}`;
      return a.amount > me.cash ? 'You need more coins' : null;
    case 'pass': return k === 'auction' ? null : wrong;
    case 'accept': {
      if (s.phase.k !== 'trade') return wrong;
      return checkSide(s, s.phase.from, s.phase.give) ?? checkSide(s, s.phase.to, s.phase.get);
    }
    case 'reject': return k === 'trade' ? null : wrong;
    case 'endTurn': return k === 'manage' ? null : wrong;
    case 'giveUp': return k === 'debt' ? null : wrong;
    case 'build': {
      if (k !== 'roll' && k !== 'manage') return wrong;
      const d = s.deeds[a.space], dist = districtOf(a.space);
      if (!d || d.owner !== p) return 'You do not own that';
      if (dist < 0) return 'Only piers can be lit';
      const all = districtSpaces(dist).map(i => s.deeds[i]);
      if (!all.every(x => x.owner === p)) return 'Own the whole district first';
      if (all.some(x => x.pawned)) return 'Redeem the whole district first';
      if (d.level >= BEACON_LEVEL) return 'Already has a beacon';
      if (all.some(x => x.level < d.level)) return 'Light the district evenly';
      if (d.level === BEACON_LEVEL - 1 ? s.beacons < 1 : s.lanterns < 1) return 'The chandler has sold out';
      return me.cash < lanternCost(a.space) ? 'You need more coins' : null;
    }
    case 'redeem': {
      if (k !== 'roll' && k !== 'manage') return wrong;
      const d = s.deeds[a.space];
      if (!d || d.owner !== p) return 'You do not own that';
      if (!d.pawned) return 'It is not pawned';
      return me.cash < redeemCost(a.space) ? 'You need more coins' : null;
    }
    case 'sell': case 'pawn': {
      if (!['roll', 'manage', 'buy', 'debt'].includes(k)) return wrong;
      const d = s.deeds[a.space];
      if (!d || d.owner !== p) return 'You do not own that';
      if (a.t === 'pawn') return d.pawned ? 'Already pawned' : districtLit(s, a.space) ? 'Sell the lights in that district first' : null;
      if (d.level < 1) return 'Nothing to sell here';
      if (districtSpaces(districtOf(a.space)).some(i => s.deeds[i].level > d.level)) return 'Sell evenly across the district';
      return d.level === BEACON_LEVEL && s.lanterns < BEACON_LEVEL - 1 ? 'Too few lanterns left to swap a beacon. Clear the district instead' : null;
    }
    case 'strip': {
      if (!['roll', 'manage', 'buy', 'debt'].includes(k)) return wrong;
      if (!isInt(a.district) || !DISTRICTS[a.district]) return 'No such district';
      const sp = districtSpaces(a.district);
      return sp.some(i => s.deeds[i].owner !== p) || !sp.some(i => s.deeds[i].level > 0) ? 'Nothing to sell here' : null;
    }
    case 'offer': {
      if (k !== 'roll' && k !== 'manage') return wrong;
      if (s.offers >= MAX_OFFERS) return 'That is enough offers for one turn';
      if (!isInt(a.to) || a.to === p || !s.players[a.to] || s.players[a.to].out) return 'Pick another captain';
      const err = checkSide(s, p, a.give) ?? checkSide(s, a.to, a.get);
      if (err) return err;
      const empty = (x: Side) => !x.cash && !x.flares && !x.deeds.length;
      return empty(a.give) || empty(a.get) ? 'Both captains must give something' : null;
    }
    default: return 'Unknown action';
  }
}

/** Every allowed action except trade offers, which are open-ended. Bids are listed at the minimum only. */
export function options(s: State, p: number): Action[] {
  if (p < 0 || p !== actor(s)) return [];
  const all: Action[] = (['roll', 'payPilot', 'useFlare', 'buy', 'decline', 'pass', 'accept', 'reject', 'endTurn', 'giveUp'] as const).map(t => ({ t }));
  if (s.phase.k === 'auction') all.push({ t: 'bid', amount: s.phase.bid + BID_STEP });
  for (const space of deedsOf(s, p)) for (const t of ['build', 'sell', 'pawn', 'redeem'] as const) all.push({ t, space });
  DISTRICTS.forEach((_, district) => all.push({ t: 'strip', district }));
  return all.filter(a => check(s, p, a) === null);
}

// ---- Playing an action ----

export function apply(prev: State, p: number, a: Action): { state: State; events: Event[] } {
  const err = check(prev, p, a);
  if (err) throw new RuleError(err);
  const s: State = JSON.parse(JSON.stringify(prev));
  const ev: Event[] = [];
  const me = s.players[p];
  switch (a.t) {
    case 'roll': roll(s, ev); break;
    case 'payPilot':
      me.cash -= PILOT_FEE; toPot(s, PILOT_FEE);
      ev.push({ e: 'pay', from: p, to: -1, amount: PILOT_FEE, why: 'the pilot' }, { e: 'fogOut', p, how: 'fee' });
      me.fog = false; me.fogTries = 0; break;
    case 'useFlare':
      me.flares--; me.fog = false; me.fogTries = 0; returnFlare(s, 1); ev.push({ e: 'fogOut', p, how: 'flare' }); break;
    case 'buy': {
      const space = (s.phase as { space: number }).space;
      me.cash -= priceOf(space); s.deeds[space].owner = p;
      ev.push({ e: 'deed', p, space, price: priceOf(space), how: 'bought' });
      afterLanding(s, ev); break;
    }
    case 'decline': {
      const space = (s.phase as { space: number }).space;
      if (!s.config.auctions) { afterLanding(s, ev); break; }
      // Bidding goes round the table, and the captain who refused bids last.
      s.phase = { k: 'auction', space, bid: 0, leader: -1, act: nextAlive(s, p), passed: [] };
      ev.push({ e: 'auction', space }); break;
    }
    case 'bid': {
      if (s.phase.k !== 'auction') break;
      s.phase.bid = a.amount; s.phase.leader = p; ev.push({ e: 'bid', p, amount: a.amount }); advanceAuction(s, ev); break;
    }
    case 'pass':
      if (s.phase.k !== 'auction') break;
      s.phase.passed.push(p); ev.push({ e: 'pass', p }); advanceAuction(s, ev); break;
    case 'build': {
      const d = s.deeds[a.space];
      me.cash -= lanternCost(a.space);
      if (++d.level === BEACON_LEVEL) { s.beacons--; s.lanterns += BEACON_LEVEL - 1; } else s.lanterns--;
      ev.push({ e: 'build', p, space: a.space }); break;
    }
    case 'sell': {
      const d = s.deeds[a.space];
      if (d.level-- === BEACON_LEVEL) { s.beacons++; s.lanterns -= BEACON_LEVEL - 1; } else s.lanterns++;
      me.cash += Math.floor(lanternCost(a.space) / 2);
      ev.push({ e: 'sell', p, space: a.space }); break;
    }
    case 'strip': strip(s, a.district); ev.push({ e: 'strip', p, district: a.district }); break;
    case 'pawn': s.deeds[a.space].pawned = true; me.cash += pawnValue(a.space); ev.push({ e: 'pawn', p, space: a.space }); break;
    case 'redeem': s.deeds[a.space].pawned = false; me.cash -= redeemCost(a.space); ev.push({ e: 'redeem', p, space: a.space }); break;
    case 'offer':
      s.offers++;
      s.phase = { k: 'trade', from: p, to: a.to, give: cleanSide(a.give), get: cleanSide(a.get), back: s.phase.k as 'roll' | 'manage' };
      ev.push({ e: 'offer', from: p, to: a.to }); break;
    case 'accept': case 'reject': {
      if (s.phase.k !== 'trade') break;
      const { from, to, give, get, back } = s.phase;
      if (a.t === 'accept') { hand(s, from, to, give); hand(s, to, from, get); }
      ev.push({ e: a.t === 'accept' ? 'traded' : 'refused', from, to });
      s.phase = { k: back }; break;
    }
    case 'giveUp': bankrupt(s, ev); settle(s, ev); break;
    case 'endTurn': nextTurn(s, ev); break;
  }
  // Selling or pawning may have raised enough to pay what is owed.
  if (s.phase.k === 'debt') settle(s, ev);
  return { state: s, events: ev };
}

const cleanSide = (x: Side): Side => ({ cash: x.cash, flares: x.flares, deeds: x.deeds.slice() });
const toPot = (s: State, n: number) => { if (s.config.fairPot) s.pot += n; };
function hand(s: State, from: number, to: number, side: Side) {
  s.players[from].cash -= side.cash; s.players[to].cash += side.cash;
  s.players[from].flares -= side.flares; s.players[to].flares += side.flares;
  for (const i of side.deeds) s.deeds[i].owner = to;
}
/** Flare cards are held outside the deck. Used ones go back to the discard pile. */
function returnFlare(s: State, n: number) {
  const inPlay = new Set([...s.deck, ...s.discard]);
  for (let i = 0; i < CARDS.length && n > 0; i++) if (CARDS[i].fx.k === 'flare' && !inPlay.has(i)) { s.discard.push(i); n--; }
}
function strip(s: State, district: number) {
  for (const i of districtSpaces(district)) {
    const d = s.deeds[i];
    if (d.level === BEACON_LEVEL) s.beacons++; else s.lanterns += d.level;
    s.players[d.owner].cash += Math.floor(lanternCost(i) / 2) * d.level;
    d.level = 0;
  }
}
function nextAlive(s: State, from: number, skip: number[] = []): number {
  for (let k = 1; k <= s.players.length; k++) {
    const i = (from + k) % s.players.length;
    if (!s.players[i].out && !skip.includes(i)) return i;
  }
  return -1;
}

function roll(s: State, ev: Event[]) {
  const p = s.turn, me = s.players[p];
  const dice: [number, number] = [int(s, 6) + 1, int(s, 6) + 1];
  const double = dice[0] === dice[1], sum = dice[0] + dice[1];
  s.dice = dice; s.again = false;
  ev.push({ e: 'dice', p, dice, double });
  if (me.fog) {
    if (double) { me.fog = false; me.fogTries = 0; ev.push({ e: 'fogOut', p, how: 'doubles' }); sail(s, ev, sum); return; }
    if (++me.fogTries < 3) { ev.push({ e: 'fogStay', p }); s.phase = { k: 'manage' }; return; }
    // Third miss: the pilot must be paid, and only then does the boat move.
    me.fog = false; me.fogTries = 0; ev.push({ e: 'fogOut', p, how: 'fee' });
    s.moveAfter = sum; s.debts.push({ from: p, to: -1, amount: PILOT_FEE, why: 'the pilot' }); settle(s, ev); return;
  }
  if (double && ++s.doubles === 3) { intoFog(s, ev); afterLanding(s, ev); return; }
  s.again = double;
  sail(s, ev, sum);
}
function intoFog(s: State, ev: Event[]) {
  const me = s.players[s.turn];
  ev.push({ e: 'move', p: s.turn, from: me.pos, to: FOG, how: 'fog' });
  me.pos = FOG; me.fog = true; me.fogTries = 0; s.again = false;
}
function sail(s: State, ev: Event[], steps: number) {
  const me = s.players[s.turn], from = me.pos;
  me.pos = (from + steps) % N;
  ev.push({ e: 'move', p: s.turn, from, to: me.pos, how: 'sail' });
  if (from + steps >= N) { me.cash += WAGE; ev.push({ e: 'pay', from: -1, to: s.turn, amount: WAGE, why: 'passing Harbour Gate' }); }
  land(s, ev);
}
function land(s: State, ev: Event[]) {
  const p = s.turn, me = s.players[p], b = BOARD[me.pos], d = s.deeds[me.pos];
  if (d) {
    if (d.owner < 0) { s.phase = { k: 'buy', space: me.pos }; return; }
    const due = d.owner === p ? 0 : toll(s, me.pos);
    if (due) s.debts.push({ from: p, to: d.owner, amount: due, why: `the toll at ${b.name}` });
  } else if (b.kind === 'dues') s.debts.push({ from: p, to: -1, amount: b.amount, why: b.name });
  else if (b.kind === 'fair' && s.pot > 0) {
    ev.push({ e: 'pay', from: -1, to: p, amount: s.pot, why: 'the Night Fair purse' }); me.cash += s.pot; s.pot = 0;
  } else if (b.kind === 'lost') intoFog(s, ev);
  else if (b.kind === 'card') { drawCard(s, ev); return; }
  settle(s, ev);
}
function drawCard(s: State, ev: Event[]) {
  if (!s.deck.length) { s.deck = shuffle(s, s.discard); s.discard = []; }
  const p = s.turn, me = s.players[p], id = s.deck.shift()!, fx = CARDS[id].fx;
  if (fx.k !== 'flare') s.discard.push(id);
  ev.push({ e: 'card', p, card: id });
  const others = alive(s).filter(i => i !== p), why = 'a Tide Bottle';
  switch (fx.k) {
    case 'goto': sail(s, ev, (fx.to - me.pos + N) % N || N); return;
    case 'ferry': { let n = 1; while (BOARD[(me.pos + n) % N].kind !== 'ferry') n++; sail(s, ev, n); return; }
    case 'back': {
      const from = me.pos; me.pos = (from - fx.n + N) % N;
      ev.push({ e: 'move', p, from, to: me.pos, how: 'back' }); land(s, ev); return;
    }
    case 'fog': intoFog(s, ev); break;
    case 'flare': me.flares++; break;
    case 'gain': me.cash += fx.n; ev.push({ e: 'pay', from: -1, to: p, amount: fx.n, why }); break;
    case 'pay': s.debts.push({ from: p, to: -1, amount: fx.n, why }); break;
    case 'fromEach': others.forEach(i => s.debts.push({ from: i, to: p, amount: fx.n, why })); break;
    case 'toEach': others.forEach(i => s.debts.push({ from: p, to: i, amount: fx.n, why })); break;
    case 'poorest': {
      const low = alive(s).reduce((a, b) => (s.players[b].cash < s.players[a].cash ? b : a));
      s.players[low].cash += fx.n; ev.push({ e: 'pay', from: -1, to: low, amount: fx.n, why }); break;
    }
    case 'upkeep': {
      const n = deedsOf(s, p).reduce((t, i) => t + (s.deeds[i].level === BEACON_LEVEL ? fx.beacon : s.deeds[i].level * fx.lantern), 0);
      if (n) s.debts.push({ from: p, to: -1, amount: n, why: 'the moths' }); break;
    }
  }
  settle(s, ev);
}

/** Pays debts in order. Stops and waits if someone is short but could still raise the money. */
function settle(s: State, ev: Event[]) {
  while (s.debts.length) {
    const d = s.debts[0], from = s.players[d.from];
    if (from.cash >= d.amount) {
      from.cash -= d.amount;
      if (d.to >= 0) s.players[d.to].cash += d.amount; else toPot(s, d.amount);
      ev.push({ e: 'pay', from: d.from, to: d.to, amount: d.amount, why: d.why });
      s.debts.shift();
    } else if (raisable(s, d.from) >= d.amount) {
      if (s.phase.k !== 'debt') ev.push({ e: 'owe', p: d.from, amount: d.amount, why: d.why });
      s.phase = { k: 'debt' }; return;
    } else bankrupt(s, ev);
    if (alive(s).length < 2) return;
  }
  if (s.moveAfter && !s.players[s.turn].out) { const n = s.moveAfter; s.moveAfter = 0; sail(s, ev, n); return; }
  s.moveAfter = 0;
  afterLanding(s, ev);
}
/** The captain at the head of the debt queue goes out. Everything they own goes to whoever they owed. */
function bankrupt(s: State, ev: Event[]) {
  const { from: p, to } = s.debts[0], me = s.players[p];
  DISTRICTS.forEach((_, d) => { if (ownsDistrict(s, p, d)) strip(s, d); });
  for (const i of deedsOf(s, p)) s.deeds[i] = to >= 0 ? { ...s.deeds[i], owner: to } : { owner: -1, level: 0, pawned: false };
  if (to >= 0) { s.players[to].cash += me.cash; s.players[to].flares += me.flares; } else { toPot(s, me.cash); returnFlare(s, me.flares); }
  Object.assign(me, { cash: 0, flares: 0, out: true, fog: false, fogTries: 0 });
  s.debts = s.debts.filter(d => d.from !== p).map(d => (d.to === p ? { ...d, to: -1 } : d));
  ev.push({ e: 'out', p, to });
  if (alive(s).length < 2) { s.debts = []; finish(s, ev, 'Last captain afloat'); }
}
function afterLanding(s: State, ev: Event[]) {
  if (s.phase.k === 'over') return;
  if (s.players[s.turn].out) { nextTurn(s, ev); return; }
  s.phase = { k: s.again ? 'roll' : 'manage' };
}
function advanceAuction(s: State, ev: Event[]) {
  if (s.phase.k !== 'auction') return;
  const { space, leader, bid, passed, act } = s.phase;
  // Anyone who cannot reach the next bid is passed over.
  const skip = s.players.flatMap((q, i) => (passed.includes(i) || i === leader || q.cash < bid + BID_STEP ? [i] : []));
  const next = nextAlive(s, act, skip);
  if (next >= 0) { s.phase.act = next; return; }
  if (leader >= 0) {
    s.players[leader].cash -= bid; s.deeds[space].owner = leader;
    ev.push({ e: 'deed', p: leader, space, price: bid, how: 'auction' });
  } else ev.push({ e: 'unsold', space });
  afterLanding(s, ev);
}
function nextTurn(s: State, ev: Event[]) {
  const next = nextAlive(s, s.turn), before = tideLevel(s);
  if (next <= s.turn) {
    const rich = s.config.target > 0 && alive(s).some(i => fortune(s, i) >= s.config.target);
    if (rich) { finish(s, ev, `Reached a fortune of ${s.config.target}`); return; }
    if (s.config.roundCap && s.round >= s.config.roundCap) { finish(s, ev, `Richest after ${s.round} rounds`); return; }
    s.round++;
  }
  s.turn = next; s.doubles = 0; s.again = false; s.offers = 0; s.phase = { k: 'roll' };
  ev.push({ e: 'turn', p: next, round: s.round, tide: tideLevel(s) > before });
}
function finish(s: State, ev: Event[], reason: string) {
  // Ties go to the captain holding more coins, then to the earlier seat.
  const winner = alive(s).reduce((a, b) => {
    const d = fortune(s, b) - fortune(s, a) || s.players[b].cash - s.players[a].cash;
    return d > 0 ? b : a;
  });
  s.phase = { k: 'over', winner, reason }; ev.push({ e: 'over', winner, reason });
}
