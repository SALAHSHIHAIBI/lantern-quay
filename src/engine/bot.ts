// Computer players. Each decision is a pure function of the state, so simulations are repeatable.
import { BOARD, GROUPS, HOTEL, STATION_RENT, groupSpaces, priceOf, streetRent } from './board.ts';
import {
  actor, alive, check, deedsOf, groupOf, houseCost, interest, minBid, mortgageValue, options, ownsGroup, sites, unmortgageCost,
} from './engine.ts';
import { next } from './rng.ts';
import type { Action, Side, State } from './types.ts';

type SpaceAction = Extract<Action, { space: number }>;
export const SKILLS = ['easy', 'steady', 'sharp'] as const;
export type Skill = (typeof SKILLS)[number];
export const TRAITS = {
  easy: { reserve: 500, value: 0.7, trades: 0.1, blocks: 0 },
  steady: { reserve: 200, value: 1, trades: 0.45, blocks: 0.3 },
  sharp: { reserve: 80, value: 1.1, trades: 0.9, blocks: 0.1 },
};
type Traits = (typeof TRAITS)[Skill];

/** What a deed is worth to p, given what p would own besides it. */
function value(s: State, i: number, mine: Set<number>): number {
  const base = s.deeds[i].mortgaged ? priceOf(i) - mortgageValue(i) - interest(i) : priceOf(i), b = BOARD[i];
  if (b.kind === 'street') {
    const rest = groupSpaces(b.group).filter(j => j !== i), have = rest.filter(j => mine.has(j)).length;
    if (have === rest.length) return base + priceOf(i) * 1.6;
    if (rest.some(j => s.deeds[j].owner >= 0 && !mine.has(j))) return base * 0.95;
    return base * (1 + 0.25 * have);
  }
  const same = [...mine].filter(j => j !== i && BOARD[j].kind === b.kind).length;
  return base + (b.kind === 'station' ? STATION_RENT[same + 1] * 0.5 : same * 60);
}
function holdings(s: State, p: number, lose: number[] = [], gain: number[] = []): number {
  const mine = new Set(deedsOf(s, p).filter(i => !lose.includes(i)).concat(gain));
  return [...mine].reduce((t, i) => t + value(s, i, mine), 0);
}
/** How much better off p is after giving `out` and receiving `inn`. */
function tradeGain(s: State, p: number, other: number, out: Side, inn: Side, blocks: number): number {
  const mine = holdings(s, p, out.deeds, inn.deeds) - holdings(s, p) + (inn.cash - out.cash) + 45 * (inn.passes - out.passes);
  const theirs = holdings(s, other, inn.deeds, out.deeds) - holdings(s, other) + (out.cash - inn.cash);
  return mine - Math.max(0, theirs) * blocks;
}
const side = (deeds: number[] = [], cash = 0): Side => ({ deeds, cash, passes: 0 });

function proposeTrade(s: State, p: number, tr: Traits, reserve: number): Action | null {
  let best: { a: Action; gain: number } | null = null;
  const mine = deedsOf(s, p);
  for (const want of Object.keys(s.deeds).map(Number)) {
    const q = s.deeds[want].owner, g = groupOf(want);
    if (q < 0 || q === p || g < 0) continue;
    if (!groupSpaces(g).every(j => j === want || s.deeds[j].owner === p)) continue; // only chase the last deed of a group
    for (const give of [null, ...mine.filter(i => groupOf(i) !== g)]) {
      const out = give === null ? [] : [give];
      // Offer just enough money that the other player should come out ahead.
      const need = -tradeGain(s, q, p, side([want]), side(out), 0.3);
      const cash = Math.ceil((Math.max(0, need) + 15) / 10) * 10;
      if (cash > s.players[p].cash - reserve / 2) continue;
      const a: Action = { t: 'offer', to: q, give: side(out, cash), get: side([want]) };
      const gain = tradeGain(s, p, q, a.give, a.get, tr.blocks);
      if (gain > 40 && (!best || gain > best.gain) && check(s, p, a) === null) best = { a, gain };
    }
  }
  return best && best.a;
}

function raiseMoney(s: State, p: number, opts: Action[]): Action {
  // Loose deeds first, then buildings from the cheapest group, then everything else.
  const mortgages = opts.filter((a): a is SpaceAction => a.t === 'mortgage').sort((a, b) => priceOf(a.space) - priceOf(b.space));
  const loose = mortgages.find(a => groupOf(a.space) < 0 || !ownsGroup(s, p, groupOf(a.space)));
  if (loose) return loose;
  const sells = opts.filter((a): a is SpaceAction => a.t === 'sell').sort((a, b) => houseCost(a.space) - houseCost(b.space));
  return sells[0] ?? opts.find(a => a.t === 'strip') ?? mortgages[0] ?? { t: 'giveUp' };
}
/** Extra rent per pound for the next building on a space. */
function buildRate(s: State, i: number): number {
  const l = s.deeds[i].level;
  // Three houses is where rents jump, so groups on the way there come first.
  return (streetRent(i, Math.min(Math.max(l + 1, 3), HOTEL)) - streetRent(i, l)) / (houseCost(i) * Math.max(1, 3 - l));
}
const bestSite = (s: State, list: number[]) => list.reduce((a, b) => (buildRate(s, b) > buildRate(s, a) ? b : a));

export function decide(s: State, skill: Skill = 'steady'): Action {
  const p = actor(s), me = s.players[p], tr = TRAITS[skill], opts = options(s, p);
  const can = (t: Action['t']) => opts.some(a => a.t === t);
  const chance = next((s.rng ^ Math.imul(p + 1, 0x9e3779b1) ^ Math.imul(s.offers + 1, 7919) ^ me.cash) >>> 0).value;
  // Hold back more as rivals build.
  const worst = Math.max(0, ...Object.keys(s.deeds).map(Number).filter(i => s.deeds[i].owner !== p && s.deeds[i].level > 0).map(i => streetRent(i, s.deeds[i].level)));
  const reserve = tr.reserve * 0.5 + Math.min(500, worst * 0.35) * (tr.reserve / 200);
  const mine = new Set(deedsOf(s, p));

  switch (s.phase.k) {
    case 'debt': return raiseMoney(s, p, opts);
    case 'trade': {
      const gain = tradeGain(s, p, s.phase.from, s.phase.get, s.phase.give, Math.max(0.3, tr.blocks));
      return { t: gain > 0 && can('accept') ? 'accept' : 'reject' };
    }
    case 'transfer': return { t: can('lift') && me.cash - unmortgageCost(s.phase.space) >= reserve ? 'lift' : 'keep' };
    case 'buy': {
      const i = s.phase.space, completes = value(s, i, mine) > priceOf(i) * 2;
      if (can('buy') && me.cash - priceOf(i) >= (completes ? 0 : tr.reserve * 0.3)) return { t: 'buy' };
      if (completes && !can('buy')) { const a = raiseMoney(s, p, opts); if (a.t === 'mortgage') return a; }
      return { t: 'decline' };
    }
    case 'claim': return { t: me.cash - GROUPS[groupOf(bestSite(s, sites(s, p, s.phase.lot)))].house >= reserve ? 'want' : 'skip' };
    case 'place': return { t: 'place', space: bestSite(s, sites(s, p, s.phase.lot)) };
    case 'auction': {
      const { lot, space: i, bid } = s.phase;
      let max: number;
      if (lot === 'deed') {
        const rivalNeeds = alive(s).some(q => q !== p && groupOf(i) >= 0 && groupSpaces(groupOf(i)).every(j => j === i || s.deeds[j].owner === q));
        max = Math.min(me.cash - tr.reserve * 0.3, value(s, i, mine) * tr.value * 0.9 + (rivalNeeds ? priceOf(i) * tr.blocks : 0));
      } else {
        const at = sites(s, p, lot);
        max = at.length ? Math.min(me.cash - reserve, houseCost(bestSite(s, at)) * 1.5 * tr.value) : 0;
      }
      const amount = Math.max(minBid(bid), Math.min(bid + (bid < max / 2 ? 30 : 10), Math.floor(max)));
      const a: Action = { t: 'bid', amount };
      return amount <= max && check(s, p, a) === null ? a : { t: 'leave' }; // its top price does not change, so it has no reason to stay
    }
    case 'between': return { t: 'done' };
  }
  // Own turn, before or after rolling: improve the position first.
  const builds = opts.filter((a): a is SpaceAction => a.t === 'build' && me.cash - houseCost(a.space) >= reserve);
  if (builds.length) return { t: 'build', space: bestSite(s, builds.map(a => a.space)) };
  const lifts = opts.filter((a): a is SpaceAction => a.t === 'unmortgage' && me.cash - unmortgageCost(a.space) >= reserve + 100);
  if (lifts.length) return lifts.find(a => ownsGroup(s, p, groupOf(a.space))) ?? lifts[0];
  if (s.phase.k === 'manage' && s.offers < 2 && chance < tr.trades) {
    const a = proposeTrade(s, p, tr, reserve);
    if (a) return a;
  }
  if (me.jail && s.phase.k === 'roll') {
    // Early on it pays to be out buying. Late in the game jail is the safest place to be.
    const forSale = Object.values(s.deeds).filter(d => d.owner < 0).length;
    if (forSale > 5 || worst < 150) { if (can('usePass')) return { t: 'usePass' }; if (can('payFine') && me.cash > reserve) return { t: 'payFine' }; }
  }
  return can('roll') ? { t: 'roll' } : { t: 'endTurn' };
}
