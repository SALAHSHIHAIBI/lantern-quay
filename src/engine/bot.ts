// Computer captains. Each decision is a pure function of the state, so simulations are repeatable.
import { BOARD, FERRY_TOLL, BEACON_LEVEL, districtSpaces, pierToll, priceOf } from './board.ts';
import {
  BID_STEP, actor, alive, check, deedsOf, districtOf, lanternCost, options, ownsDistrict, redeemCost, tideLevel,
} from './engine.ts';
import { next } from './rng.ts';
import type { Action, Side, State } from './types.ts';

type SpaceAction = Extract<Action, { space: number }>;
export type Skill = 'easy' | 'steady' | 'sharp';
export const TRAITS = {
  easy: { reserve: 700, value: 0.6, trades: 0.05, blocks: 0 },
  steady: { reserve: 220, value: 1, trades: 0.35, blocks: 0.3 },
  sharp: { reserve: 60, value: 1, trades: 0.9, blocks: 0.1 },
};

/** What a deed is worth to p, given what p would own besides it. */
function worth(s: State, p: number, i: number, mine: Set<number>): number {
  const base = priceOf(i) * (s.deeds[i].pawned ? 0.5 : 1), b = BOARD[i];
  if (b.kind === 'pier') {
    const rest = districtSpaces(b.district).filter(j => j !== i);
    const have = rest.filter(j => mine.has(j)).length;
    if (have === rest.length) return base + priceOf(i) * 1.6;
    if (rest.some(j => s.deeds[j].owner >= 0 && !mine.has(j))) return base * 0.95;
    return base * (1 + 0.25 * have);
  }
  const same = [...mine].filter(j => j !== i && BOARD[j].kind === b.kind).length;
  return base + (b.kind === 'ferry' ? FERRY_TOLL[same + 1] * 0.8 : same * 60);
}
function holdings(s: State, p: number, lose: number[] = [], gain: number[] = []): number {
  const mine = new Set(deedsOf(s, p).filter(i => !lose.includes(i)).concat(gain));
  return [...mine].reduce((t, i) => t + worth(s, p, i, mine), 0);
}
/** How much better off p is after giving `out` and receiving `inn`. */
function tradeGain(s: State, p: number, other: number, out: Side, inn: Side, blocks: number): number {
  const mine = holdings(s, p, out.deeds, inn.deeds) - holdings(s, p) + (inn.cash - out.cash) + 45 * (inn.flares - out.flares);
  const theirs = holdings(s, other, inn.deeds, out.deeds) - holdings(s, other) + (out.cash - inn.cash);
  return mine - Math.max(0, theirs) * blocks;
}
const side = (deeds: number[] = [], cash = 0): Side => ({ deeds, cash, flares: 0 });

function proposeTrade(s: State, p: number, tr: (typeof TRAITS)['easy'], reserve: number): Action | null {
  let best: { a: Action; gain: number } | null = null;
  const mine = deedsOf(s, p);
  for (const want of Object.keys(s.deeds).map(Number)) {
    const q = s.deeds[want].owner, d = districtOf(want);
    if (q < 0 || q === p || d < 0) continue;
    if (!districtSpaces(d).every(j => j === want || s.deeds[j].owner === p)) continue; // only chase completions
    for (const give of [null, ...mine.filter(i => districtOf(i) !== d)]) {
      const g = give === null ? [] : [give];
      // Offer just enough coins that the other captain should come out ahead.
      const need = -tradeGain(s, q, p, side([want]), side(g), 0.3);
      const cash = Math.ceil((Math.max(0, need) + 15) / 10) * 10;
      if (cash > s.players[p].cash - reserve / 2) continue;
      const a: Action = { t: 'offer', to: q, give: side(g, cash), get: side([want]) };
      const gain = tradeGain(s, p, q, a.give, a.get, tr.blocks);
      if (gain > 40 && (!best || gain > best.gain) && check(s, p, a) === null) best = { a, gain };
    }
  }
  return best && best.a;
}

function raiseMoney(s: State, p: number, opts: Action[]): Action {
  // Loose deeds first, then lights from the cheapest district, then everything else.
  const pawns = opts.filter((a): a is SpaceAction => a.t === 'pawn').sort((a, b) => priceOf(a.space) - priceOf(b.space));
  const loose = pawns.find(a => districtOf(a.space) < 0 || !ownsDistrict(s, p, districtOf(a.space)));
  if (loose) return loose;
  const sells = opts.filter((a): a is SpaceAction => a.t === 'sell').sort((a, b) => lanternCost(a.space) - lanternCost(b.space));
  return sells[0] ?? opts.find(a => a.t === 'strip') ?? pawns[0] ?? { t: 'giveUp' };
}

export function decide(s: State, skill: Skill = 'steady'): Action {
  const p = actor(s), me = s.players[p], tr = TRAITS[skill], opts = options(s, p);
  const can = (t: Action['t']) => opts.some(a => a.t === t);
  const chance = next((s.rng ^ Math.imul(p + 1, 0x9e3779b1) ^ Math.imul(s.offers + 1, 7919) ^ me.cash) >>> 0).value;
  // Danger grows as rivals light their districts.
  const worst = Math.max(0, ...Object.keys(s.deeds).map(Number).filter(i => s.deeds[i].owner !== p && s.deeds[i].level > 0)
    .map(i => pierToll(priceOf(i), s.deeds[i].level) * (1 + 0.25 * tideLevel(s))));
  const reserve = tr.reserve * 0.5 + Math.min(500, worst * 0.35) * (tr.reserve / 220);
  const mine = new Set(deedsOf(s, p));

  switch (s.phase.k) {
    case 'debt': return raiseMoney(s, p, opts);
    case 'trade': {
      const gain = tradeGain(s, p, s.phase.from, s.phase.get, s.phase.give, Math.max(0.3, tr.blocks));
      return { t: gain > 0 && check(s, p, { t: 'accept' }) === null ? 'accept' : 'reject' };
    }
    case 'buy': {
      const i = s.phase.space, completes = worth(s, p, i, mine) > priceOf(i) * 2;
      const keep = completes ? 0 : tr.reserve * 0.4;
      if (can('buy') && me.cash - priceOf(i) >= keep) return { t: 'buy' };
      if (completes && !can('buy')) { const a = raiseMoney(s, p, opts); if (a.t === 'pawn') return a; }
      return { t: 'decline' };
    }
    case 'auction': {
      const i = s.phase.space;
      const rivalNeeds = alive(s).some(q => q !== p && districtOf(i) >= 0 && districtSpaces(districtOf(i)).every(j => j === i || s.deeds[j].owner === q));
      const max = Math.min(me.cash - tr.reserve * 0.3, worth(s, p, i, mine) * tr.value * 0.9 + (rivalNeeds ? priceOf(i) * tr.blocks : 0));
      const step = s.phase.bid < max / 2 ? 30 : BID_STEP;
      const bid = Math.max(s.phase.bid + BID_STEP, Math.min(s.phase.bid + step, Math.floor(max / 10) * 10));
      const a: Action = { t: 'bid', amount: bid };
      return bid <= max && check(s, p, a) === null ? a : { t: 'pass' };
    }
  }
  // Own turn, before or after rolling: improve the position first.
  const builds = opts.filter((a): a is SpaceAction => a.t === 'build' && me.cash - lanternCost(a.space) >= reserve);
  if (builds.length) {
    const rate = (i: number) => {
      const l = s.deeds[i].level, base = pierToll(priceOf(i), l) * (l ? 1 : 2);
      return (pierToll(priceOf(i), Math.min(l + 1, BEACON_LEVEL)) - base) / lanternCost(i);
    };
    return builds.reduce((a, b) => (rate(b.space) > rate(a.space) ? b : a));
  }
  const redeems = opts.filter((a): a is SpaceAction => a.t === 'redeem' && me.cash - redeemCost(a.space) >= reserve + 100);
  if (redeems.length) return redeems.find(a => ownsDistrict(s, p, districtOf(a.space))) ?? redeems[0];
  if (s.phase.k === 'manage' && s.offers < 2 && chance < tr.trades) {
    const a = proposeTrade(s, p, tr, reserve);
    if (a) return a;
  }
  if (me.fog && s.phase.k === 'roll') {
    // Early on it pays to be out buying. Late in the game the fog is the safest place to be.
    const forSale = Object.values(s.deeds).filter(d => d.owner < 0).length;
    if (forSale > 5 || worst < 150) { if (can('useFlare')) return { t: 'useFlare' }; if (can('payPilot') && me.cash > reserve) return { t: 'payPilot' }; }
  }
  return can('roll') ? { t: 'roll' } : { t: 'endTurn' };
}
