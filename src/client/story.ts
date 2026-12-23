// Follows the game the way a commentator does, and picks the big moments worth a word. It knows no words itself.
import { GROUPS, HOTEL, groupSpaces } from '../engine/board.ts';
import type { Event, State } from '../engine/types.ts';
import type { Line, Moment, Talk } from './contract.ts';

/** Something to talk about. `p` is the player it is about. */
export interface Cue { when: Moment; p: number }
/** Seconds of silence a moment needs before it. */
const PAUSE: Record<Moment, number> = { over: 0, out: 0, jail: 0, set: 0, hotel: 4, rent: 4 };
/** These cannot wait, so they cut off a line that is being spoken. */
const LAST: Moment[] = ['out', 'over'];
/** A line may come back after this many seconds. */
const AGAIN = 1200;

export class Story {
  private sets: Set<number> | null = null;
  /** What is worth saying about an event. `s` is the game after it. */
  see(e: Event, s: State): Cue | null {
    // Sets that were complete when this page opened are old news.
    this.sets ??= new Set(e.e === 'deed' || e.e === 'traded' ? [] : this.full(s).map(f => f.i));
    switch (e.e) {
      case 'move': return e.how === 'jail' ? { when: 'jail', p: e.p } : null;
      case 'pay': return e.why === 'rent' && (e.amount >= 200 || (e.amount >= 50 && e.amount >= 0.35 * (s.players[e.from].cash + e.amount))) ? { when: 'rent', p: e.from } : null;
      case 'deed': return this.fresh(s, e.p);
      case 'traded': return this.fresh(s, e.from) ?? this.fresh(s, e.to);
      case 'build': return s.deeds[e.space].level >= HOTEL ? { when: 'hotel', p: e.p } : null;
      case 'out': case 'quit': this.sets = new Set(this.full(s).map(f => f.i)); return { when: 'out', p: e.p };
      case 'over': return { when: 'over', p: e.winner };
      default: return null;
    }
  }
  private full(s: State) { return GROUPS.flatMap((_, i) => { const g = groupSpaces(i), o = s.deeds[g[0]]?.owner ?? -1; return o >= 0 && g.every(d => s.deeds[d]?.owner === o) ? [{ i, o }] : []; }); }
  private fresh(s: State, p: number): Cue | null { const f = this.full(s).find(x => x.o === p && !this.sets!.has(x.i)); if (!f) return null; this.sets!.add(f.i); return { when: 'set', p }; }
}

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
}
