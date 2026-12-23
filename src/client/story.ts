// Follows the game the way a commentator does: remembers who paid where and who sold what, and picks the moments worth a word. It knows no words itself.
import { BOARD, GROUPS, HOTEL, groupSpaces } from '../engine/board.ts';
import type { Event, Side, State } from '../engine/types.ts';
import type { Line, Moment, Talk } from './contract.ts';

/** Something to talk about. `p` is the player it is about. */
export interface Cue { when: Moment; p: number }
/** Seconds of silence a moment needs before it. 0 is always said, and only those in `LAST` cut off a line that is being spoken. */
const PAUSE: Record<Moment, number> = {
  start: 0, over: 0, out: 0, jail: 0, set: 0, back: 0, hotel: 4, rent: 4, third: 6, debt: 6, auction: 8, trade: 4, bargain: 8, broke: 12, rich: 12, free: 10, refused: 14, mortgage: 18, house: 14, tax: 18, stay: 18, buy: 22, quiet: 35,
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

/** A line may come back after this many seconds. */
const AGAIN = 1200;
/** Chooses the words, and decides when to keep quiet. */
export class Chooser {
  private used = new Map<Line[], number>(); private talk: Talk; private free = -99;
  constructor(talk: Talk) { this.talk = talk; }
  /** The last word was spoken at this time, in seconds. */
  done(at: number) { this.free = at; }
  /** `speaking` says that a line is being spoken now. `token` is the piece the moment is about. */
  pick(when: Moment, token: number, now: number, speaking: boolean): Line[] | null {
    if (speaking ? !LAST.includes(when) : now - this.free < PAUSE[when]) return null;
    // Lines about the piece come first. Better silence than a joke everyone has just heard.
    const fresh = (list?: Line[][]) => (list ?? []).filter(x => now - (this.used.get(x) ?? -AGAIN) >= AGAIN), own = fresh(this.talk.own?.[token]?.[when]), from = own.length ? own : fresh(this.talk.any[when]), it = from[Math.floor(Math.random() * from.length)];
    if (!it) return null; this.used.set(it, now); return it;
  }
  /** Reminder `n` for whoever keeps the others waiting, counted from 0. Every second one says who is meant. */
  nudge(what: 'roll' | 'end', token: number, n: number, now: number): Line[] | null {
    const t = this.talk.nudge; if (!t) return null; const steps = [...t[what], ...t.late], list = steps[Math.min(n, steps.length - 1)], call = this.talk.own?.[token]?.call, last = (x: Line[]) => this.used.get(x) ?? -Infinity;
    // The one that was heard longest ago, so that a slow table does not hear the same one twice running.
    const oldest = Math.min(...list.map(last)), from = list.filter(x => last(x) === oldest), it = from[Math.floor(Math.random() * from.length)];
    this.used.set(it, now); return n % 2 === 0 && call ? [call, ...it] : it;
  }
}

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
