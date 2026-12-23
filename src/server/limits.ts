/** Lets each address do something `max` times in each stretch of `ms`. */
export class Limiter {
  private max: number; private ms: number; private seen = new Map<string, { n: number; until: number }>();
  constructor(max: number, ms: number) { this.max = max; this.ms = ms; }
  private now(who: string) {
    const t = Date.now();
    if (this.seen.size > 10000) for (const [k, v] of this.seen) if (v.until < t) this.seen.delete(k);
    let e = this.seen.get(who);
    if (!e || e.until < t) this.seen.set(who, e = { n: 0, until: t + this.ms });
    return e;
  }
  spent(who: string) { return this.now(who).n >= this.max; }
  take(who: string) { const e = this.now(who); if (e.n >= this.max) return false; e.n++; return true; }
}
