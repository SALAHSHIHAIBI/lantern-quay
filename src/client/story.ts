// Follows the game the way a commentator does: remembers who paid where and who sold what, and picks the moments worth a word. It knows no words itself.
import { BOARD, GROUPS, HOTEL, groupSpaces } from '../engine/board.ts';
import type { Event, Side, State } from '../engine/types.ts';
import { clip, type Line, type Moment, type Nudges, type Talk } from './contract.ts';

/** Something to talk about. `p` is the player it is about. */
export interface Cue { when: Moment; p: number }
/** Seconds of silence a moment needs before it. 0 is always said, and only those in `LAST` cut off a line that is being spoken. */
const PAUSE: Record<Moment, number> = {
  start: 0, over: 0, out: 0, jail: 0, set: 0, back: 0, hotel: 6, rent: 6, third: 9, debt: 9, auction: 12, trade: 6, bargain: 12, broke: 18, rich: 18, free: 15, refused: 20, mortgage: 25, house: 20, tax: 25, stay: 25, buy: 30, quiet: 50,
};
const LAST: Moment[] = ['start', 'out', 'over'];

export class Story {
  private visits = new Map<string, number>(); private sold = new Map<number, Set<number>>(); private sets: Set<number> | null = null; private low = new Set<number>(); private high = new Set<number>(); private bidder = -1; private begun = false;
  /** What is worth saying about an event. `s` is the game after it, and `deal` is the trade that was just agreed. */
  see(e: Event, s: State, deal?: { from: number; to: number; give: Side; get: Side } | null): Cue | null {
    // Sets that were complete when this page opened are old news.
    this.sets ??= new Set(e.e === 'deed' || e.e === 'traded' ? [] : this.full(s).map(f => f.i));
    switch (e.e) {
      case 'turn': {
        const cash = s.players[e.p].cash; if (!this.begun) { this.begun = true; if (s.round <= 1) return { when: 'start', p: e.p }; }
        if (cash >= 300) this.low.delete(e.p); if (cash < 1800) this.high.delete(e.p);
        if (cash < 100 && !this.low.has(e.p)) { this.low.add(e.p); return { when: 'broke', p: e.p }; }
        if (cash >= 2500 && !this.high.has(e.p)) { this.high.add(e.p); return { when: 'rich', p: e.p }; }
        return { when: 'quiet', p: e.p };
      }
      case 'move': return e.how === 'jail' ? { when: 'jail', p: e.p } : null;
      case 'free': return { when: 'free', p: e.p };
      case 'stay': return { when: 'stay', p: e.p };
      case 'owe': return { when: 'debt', p: e.p };
      case 'pay': {
        if (e.why === 'tax') return { when: 'tax', p: e.from }; if (e.why !== 'rent' || e.space === undefined) return null;
        const k = `${e.from}/${e.space}`, n = (this.visits.get(k) ?? 0) + 1; this.visits.set(k, n);
        if (this.sold.get(e.space)?.has(e.from)) return { when: 'back', p: e.from };
        if (e.amount >= 200 || e.amount >= 0.35 * (s.players[e.from].cash + e.amount) && e.amount >= 50) return { when: 'rent', p: e.from };
        return n >= 3 ? { when: 'third', p: e.from } : null;
      }
      case 'auction': this.bidder = -1; return e.lot === 'deed' ? { when: 'auction', p: -1 } : null;
      case 'deed': {
        const full = this.fresh(s, e.p); if (full) return full; const at = BOARD[e.space], price = 'price' in at ? at.price : 0;
        return e.how === 'auction' ? (e.price < price / 2 ? { when: 'bargain', p: e.p } : null) : { when: 'buy', p: e.p };
      }
      case 'build': return { when: s.deeds[e.space].level >= HOTEL ? 'hotel' : 'house', p: e.p };
      case 'traded': {
        if (deal) for (const [side, by] of [[deal.give, deal.from], [deal.get, deal.to]] as const) for (const d of side.deeds) { const had = this.sold.get(d) ?? new Set<number>(); had.add(by); had.delete(by === deal.from ? deal.to : deal.from); this.sold.set(d, had); }
        return this.fresh(s, e.from) ?? this.fresh(s, e.to) ?? { when: 'trade', p: e.from };
      }
      case 'refused': return { when: 'refused', p: e.from };
      case 'mortgage': return { when: 'mortgage', p: e.p };
      case 'out': case 'quit': this.know(s); return { when: 'out', p: e.p };
      case 'over': return { when: 'over', p: e.winner };
      default: return null;
    }
  }
  private full(s: State) { return GROUPS.flatMap((_, i) => { const g = groupSpaces(i), o = s.deeds[g[0]]?.owner ?? -1; return o >= 0 && g.every(d => s.deeds[d]?.owner === o) ? [{ i, o }] : []; }); }
  private know(s: State) { this.sets = new Set(this.full(s).map(f => f.i)); }
  private fresh(s: State, p: number): Cue | null { const f = this.full(s).find(x => x.o === p && !this.sets!.has(x.i)); if (!f) return null; this.sets!.add(f.i); return { when: 'set', p }; }
}

/** What was heard, and when, so that the next game does not start with the same jokes. A browser keeps it as text. */
export interface Memory { get(): string; set(v: string): void }
/** Chooses the words, and decides when to keep quiet. No exchange comes twice in a game. The next game starts with what has not been heard yet, then with what was heard longest ago. */
export class Chooser {
  private talk: Talk; private free = -99; private before: Moment | null = null; private rude: () => boolean; private memory: Memory; private chance: () => number;
  /** How many exchanges were ever heard, how many of them before this game, and the number each one had. */
  private heard: { n: number; from: number; at: Record<string, number> } = { n: 0, from: 0, at: {} };
  /** `rude` says whether the lines for adults are wanted now. */
  constructor(talk: Talk, memory: Memory = { get: () => '', set() {} }, rude = () => false, chance = Math.random) {
    this.talk = talk; this.memory = memory; this.rude = rude; this.chance = chance;
    try { const h = JSON.parse(memory.get()); if (h.n >= 0 && h.from >= 0 && h.at) this.heard = h; } catch { /* nothing heard yet */ }
  }
  get canSwear() { return !!this.talk.adults; }
  /** A new game: everything may be said again. */
  begin() { this.heard.from = this.heard.n; this.before = null; this.save(); }
  /** The last word was spoken at this time, in seconds. */
  done(at: number) { this.free = at; }
  /** `speaking` says that a line is being spoken now. `token` is the piece the moment is about. */
  pick(when: Moment, token: number, now: number, speaking: boolean): Line[] | null {
    const last = LAST.includes(when); if (!last && (speaking || when === this.before || now - this.free < PAUSE[when])) return null;
    // Lines about the piece come first. Better silence than a joke everyone has just heard.
    const { adults, any, own } = this.talk, list = this.rude() && adults ? this.fresh(adults.any[when]) : [own?.[token]?.[when], any[when]].map(x => this.fresh(x)).find(x => x.length) ?? [];
    // An old joke is left out now and then, and more often when a moment has only a few.
    const it = this.next(list); if (!it || !last && this.at(it) && this.chance() < 1 / (list.length + 1)) return null;
    this.before = when; return this.say(it);
  }
  /** Reminder `n` for whoever keeps the others waiting, counted from 0. Every second one says who is meant. These may come back when all of them were heard, because the table is still waiting. */
  nudge(what: 'roll' | 'end', token: number, n: number): Line[] | null {
    const t = this.talk.nudge; if (!t) return null; const step = (x: Nudges) => { const all = [...x[what], ...x.late]; return all[Math.min(n, all.length - 1)]; }, a = this.rude() && this.talk.adults?.nudge, clean = step(t);
    const it = this.next([...(a ? [step(a), a[what].flat()] : []), clean].map(x => this.fresh(x)).find(x => x.length) ?? []) ?? clean.reduce((x, y) => (this.at(y) < this.at(x) ? y : x)), call = this.talk.own?.[token]?.call;
    this.say(it); return n % 2 === 0 && call ? [call, ...it] : it;
  }
  private at(x: Line[]) { return this.heard.at[key(x)] ?? 0; }
  private fresh(list?: Line[][]) { return (list ?? []).filter(x => this.at(x) <= this.heard.from); }
  /** One that was never heard, or else the one heard longest ago. */
  private next(list: Line[][]): Line[] | undefined { const oldest = Math.min(...list.map(x => this.at(x))), from = list.filter(x => this.at(x) === oldest); return from[Math.floor(this.chance() * from.length)]; }
  private say(x: Line[]) { this.heard.at[key(x)] = ++this.heard.n; this.save(); return x; }
  private save() { this.memory.set(JSON.stringify(this.heard)); }
}
const key = (x: Line[]) => clip(x[x.length - 1]).slice(0, -4);

/** Seconds of waiting before each reminder. After the last one there is silence: nobody is coming. */
export const GAPS = [15, 15, 20, 30, 45, 60, 60];
/** Counts how long the table has been waiting for one player. */
export class Patience {
  private key = ''; private from = 0; private n = 0;
  /** What the table waits for, or '' for nothing. It returns the number of the reminder that is due, or -1. */
  due(key: string, now: number): number {
    if (key !== this.key) { this.key = key; this.n = 0; this.from = now; }
    if (!key || this.n >= GAPS.length || now - this.from < GAPS[this.n]) return -1;
    this.from = now; return this.n++;
  }
  /** The player is busy, or somebody is talking: the pause starts again, but not the mood. */
  touch(now: number) { this.from = now; }
}
