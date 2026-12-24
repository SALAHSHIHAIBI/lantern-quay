// A board that comes apart: how it puts itself together when a game begins, and what happens when somebody throws it over.
// It only moves the picture. Everything is given how it moves on top of standing in its place, so at the end nothing has moved at all.
import { Matrix4, Quaternion, Vector3 } from 'three';

/** Something that stands on the board. `at` is the middle of its foot. */
export interface Thing { kind: 'part' | 'deck' | 'house' | 'piece' | 'dice'; at: Vector3; r: number; h: number; set(m: Matrix4): void }
/** What a moment looks like: how the board lies, and how much there is of the life in its middle. */
export interface Scenery { board(p: Vector3, q: Quaternion): void; life(k: number): void; hit(loud: number): void }

const PI = Math.PI, HALF = 6.95, unit = (t: number) => Math.max(0, Math.min(1, t)), ease = (t: number) => t * t * (3 - 2 * t), X = new Vector3(1, 0, 0), NONE = new Vector3(0, 0, 0);
/** The same number every time for the same thing, so that every screen at the table sees the same flight. */
const luck = (n: number) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

export class Upheaval {
  private things: Thing[]; private see: Scenery; private down = new Set<number>(); private last = -1; private m = new Matrix4(); private a = new Matrix4(); private p = new Vector3(); private q = new Quaternion(); private s = new Vector3(); private B = new Matrix4(); private bp = new Vector3(); private bq = new Quaternion(); private seed: number;
  constructor(things: Thing[], see: Scenery, seed = 0) { this.things = things; this.see = see; this.seed = seed * 97; }
  /** Moves by `d`, turned by `q` and stretched about its own foot. */
  private put(x: Thing, d: Vector3, q: Quaternion, wide: number, tall: number) { x.set(this.m.compose(this.p.copy(x.at).add(d), q, this.s.set(wide, tall, wide)).multiply(this.a.makeTranslation(-x.at.x, -x.at.y, -x.at.z))); }
  private none(x: Thing) { this.put(x, NONE, this.q.identity(), 1e-4, 1e-4); }
  /** `f` is how far it has fallen: 1 is down. After that it settles. `spin` is how much it still turns on the way. */
  private fall(x: Thing, i: number, f: number, high: number, spin: number, loud: number) {
    if (f <= 0) { this.none(x); return; }
    const up = Math.max(0, 1 - f), after = f - 1, sq = f < 1 ? 0 : -0.2 * Math.cos(after * 7) * Math.exp(-after * 4.5); if (f >= 1) this.land(i, loud); this.q.setFromAxisAngle(this.v.set(luck(i + 3) - 0.5, 1.2, luck(i + 9) - 0.5).normalize(), up * spin);
    this.put(x, this.v.set(0, f < 1 ? high * (1 - f * f) : 0, 0), this.q, 1 - sq * 0.4, 1 + sq);
  }
  private v = new Vector3();
  private land(i: number, loud: number) { if (this.down.has(i)) return; this.down.add(i); const now = performance.now(); if (now - this.last > 65 || loud > 0.6) { this.last = now; this.see.hit(loud); } }
  private lay(y: number, tilt: number) { this.bp.set(0, y, 0); this.bq.setFromAxisAngle(X, tilt); this.B.makeRotationFromQuaternion(this.bq).setPosition(this.bp); this.see.board(this.bp, this.bq); }

  /** From an empty table to a city, `t` from 0 to 1. Round the edge first, then the towers, then the pieces. */
  open(t: number) {
    const f = t / 0.13, after = f - 1, hop = f < 1 ? 7 * (1 - f * f) : 0.16 * Math.abs(Math.sin(after * 5)) * Math.exp(-after * 2.6); this.lay(t >= 1 ? 0 : hop, f < 1 ? 0.35 * (1 - f) : 0); if (f >= 1) this.land(-1, 1); this.see.life(ease(unit((t - 0.78) / 0.12)));
    this.things.forEach((x, i) => {
      if (t >= 1) { this.put(x, NONE, this.q.identity(), 1, 1); return; }
      const far = Math.hypot(x.at.x, x.at.z), round = (Math.atan2(x.at.x, -x.at.z) + PI) / (2 * PI), tall = x.h > 0.9 && x.r < 0.4;
      if (x.kind === 'part') { const from = (far > 2.7 ? 0.17 + round * 0.36 : 0.52 + (far / 2.7) * 0.16) + luck(i) * 0.03;
        if (tall) { const g = unit((t - from) / 0.12), k = g < 1 ? 1 - (1 - g) ** 3 * Math.cos(g * 7) : 1; if (t < from) this.none(x); else { if (g > 0.3) this.land(i, 0.3); this.put(x, NONE, this.q.identity(), Math.min(1, 0.55 + g), Math.max(0.01, k)); } } else this.fall(x, i, (t - from) / 0.075, 4.5, x.r > 0.25 ? 1.1 : 0, 0.32); return; }
      const from = x.kind === 'deck' ? 0.72 : x.kind === 'house' ? 0.76 : x.kind === 'dice' ? 0.9 + (i % 2) * 0.02 : 0.79 + (i % 8) * 0.017; this.fall(x, i, (t - from) / 0.07, 4, x.kind === 'dice' ? 5 : 2.2, 0.55);
    });
  }
  /** Thrown over: hands under the near edge, up, round, and everything on it goes. Then it all comes down where it was. `sec` is how long the whole of it takes. `calm` only makes it jump. */
  flip(t: number, sec: number, calm = false) {
    if (t >= 1) { this.lay(0, 0); this.see.life(1); for (const x of this.things) this.put(x, NONE, this.q.identity(), 1, 1); return; }
    if (calm) { const y = 0.5 * Math.abs(Math.sin(t * PI * 2)) * (1 - t); this.lay(y, 0); for (const [i, x] of this.things.entries()) this.put(x, this.v.set(0, y * (1.3 + luck(i)), 0), this.q.identity(), 1, 1); if (t > 0.5) this.land(-1, 0.8); return; }
    const s = unit((t - 0.07) / 0.31), tilt = (u: number) => -2 * PI * (u < 0.5 ? 2 * u * u * 0.6 + u * 0.4 : 1 - (2 * (1 - u) ** 2 * 0.6 + (1 - u) * 0.4)), lift = (u: number) => HALF * 1.02 * Math.sin(PI * u) ** 0.55, after = (t - 0.38) * 9;
    if (t < 0.07) this.lay(0.05 * Math.abs(Math.sin(t * 180)), -0.025 * Math.abs(Math.sin(t * 90))); else if (s < 1) this.lay(lift(s), tilt(s)); else { this.lay(0.3 * Math.abs(Math.sin(after * 3)) * Math.exp(-after * 2.4), 0); this.land(-1, 1); }
    this.see.life(t < 0.09 ? 1 : ease(unit((t - 0.84) / 0.1)));
    const go = 0.07 + 0.31 * 0.13; if (t >= go) this.land(-2, 0.9);
    this.things.forEach((x, i) => {
      const n = i + this.seed;
      if (t < go) { x.set(this.B); return; }
      const T = (t - go) * sec, gone = 1.15 + luck(n) * 0.25;
      if (T < gone) { // through the air, away from whoever did it
        const y = lift(0.13), a = tilt(0.13), py = y + x.at.y * Math.cos(a) - x.at.z * Math.sin(a), pz = x.at.z * Math.cos(a) + x.at.y * Math.sin(a), light = x.kind === 'part' ? 1 : 1.25;
        this.v.set(x.at.x * 0.5 + (luck(n + 1) - 0.5) * 9, (7 + luck(n + 2) * 6) * light, -5 - luck(n + 4) * 9).multiplyScalar(T); this.v.y -= 8 * T * T; this.v.add(this.p.set(0, py - x.at.y, pz - x.at.z));
        this.q.setFromAxisAngle(this.s.set(-1 - luck(n + 5), luck(n + 6) - 0.5, luck(n + 7) - 0.5).normalize(), T * (3 + luck(n + 8) * 6) - a); const k = unit((gone - T) / 0.25); this.put(x, this.v, this.q, Math.max(1e-4, k), Math.max(1e-4, k)); return;
      }
      const far = Math.hypot(x.at.x, x.at.z) / 9, late = x.kind === 'part' ? 0.42 + (luck(n + 11) * 0.6 + far * 0.4) * 0.34 : x.kind === 'dice' ? 0.9 : x.kind === 'piece' ? 0.8 + luck(n + 12) * 0.1 : 0.74 + luck(n + 12) * 0.08; this.fall(x, i, (t - late) / 0.085, 8, 4, x.kind === 'part' ? 0.35 : 0.6);
    });
  }
}
