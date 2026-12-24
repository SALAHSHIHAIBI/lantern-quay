// How the pieces move, each in its own way. `t` is the time in seconds, for what they do on their own; `g` is the journey, if one is on.
// Every trick is at rest at 0 and at 1.
import type { Going } from '../../client/contract.ts';
import { goose, honk } from './goose.ts';
import type { Name, Puppet } from './models.ts';

const sin = Math.sin, cos = Math.cos, PI = Math.PI, PI2 = PI * 2, soft = (t: number) => t * t * (3 - 2 * t), bump = (t: number) => (t <= 0 || t >= 1 ? 0 : sin(PI * t)), bell = (t: number, a: number, b: number) => bump((t - a) / (b - a));
/** Now and then: 1 for a moment, once in every `every` seconds. */
const now = (t: number, every: number, long: number) => bump((t % every) / long);
export interface Moves { model: Name; size: number; move(p: Puppet, t: number, g?: Going): void; trick(p: Puppet, t: number): void }

function bee(p: Puppet, t: number, up: number, tilt: number, sway: number, flap: number) { // `up` is how high it hovers, `flap` how hard it beats its wings
  p.shift('hips', 0, up, sway * 0.05); p.turn('hips', sway * 0.18, 0, tilt); p.turn('tail', 0, sway * 0.16, -tilt * 0.6 + sin(t * 2.1) * 0.05 - up * 0.5);
  const beat = flap * sin(t * 95) * 0.75; for (const [n, s] of [['L', -1], ['R', 1]] as const) { p.turn(`wing${n}`, s * (-0.12 * flap + beat), 0, 0); p.turn(`leg${n}`, s * up * 0.7, 0, up * 1.6 + sin(t * 5 + s) * 0.08 * flap); p.turn(`horn${n}`, sin(t * 1.7 + s) * 0.09, 0, sin(t * 2.3 + s * 2) * 0.13 - up * 0.5); }
}
const hop = (steps: number) => { const x = steps % 1; return { up: bump((x - 0.12) / 0.76), down: bump((x + 0.12) % 1 / 0.24) }; };
const FEET = ['FL', 'FR', 'BL', 'BR'] as const, BRIM = [['brimF', 0, 1], ['brimB', 0, -1], ['brimL', -1, 0], ['brimR', 1, 0]] as const;
/** The brim: above 0 it is up in the air, below 0 it hangs. */
const brim = (p: Puppet, x: number, wave: (k: number) => number = () => 0) => BRIM.forEach(([n, a, b], k) => { const y = x + wave(k); p.turn(n, a * y, 0, b * y); });

/** In the order of the words. */
export const MOVES: Moves[] = [
  { model: 'bee', size: 0.62,
    move(p, t, g) { const go = g?.free ?? 0, look = now(t, 9, 1.4), k = Math.max(go, look * 0.35); bee(p, t, go * 0.42 + go * sin(t * 6) * 0.03, -go * 0.2 * (g?.speed ?? 0), go * sin((g?.steps ?? 0) * PI), k); p.turn('head', 0, (1 - go) * sin(t * 0.7) * 0.25, sin(t * 1.3) * 0.06); },
    trick(p, t) { const b = bump(t), a = soft(t) * PI2; bee(p, t * 2, b * 0.55, sin(a) * 0.3, sin(a * 2) * 0.8 * b, Math.min(1, b * 3)); p.turn('hips', cos(a) * 0.5 * b, a, -0.25 * b); p.shift('hips', sin(a) * 0.3, b * 0.5, (1 - cos(a)) * 0.12); } }, // up, round and home again
  { model: 'tram', size: 0.62,
    move(p, t, g) { const go = g?.free ?? 0, s = (g?.steps ?? 0) * PI2; p.turn('body', go * (sin(s * 1.5) * 0.045 - (g?.bend ?? 0) * 0.10), 0, (g?.push ?? 0) * 0.06 * go); p.shift('body', 0, go * Math.abs(sin(s * 3)) * 0.012 + sin(t * 7) * 0.0012, 0); p.turn('truckF', 0, (g?.bend ?? 0) * 0.45 * go, 0); p.turn('truckB', 0, -(g?.bend ?? 0) * 0.45 * go, 0); p.turn('arm', 0, 0, go * sin(s * 2) * 0.05 + now(t, 11, 0.6) * 0.06); },
    trick(p, t) { const x = t < 0.55 ? bump(t / 0.55) * 0.34 : -bump((t - 0.55) / 0.45) * 0.07; p.shift('hips', x, 0, 0); p.turn('body', sin(t * 8 * PI) * 0.07 * (1 - t) * Math.min(1, t * 8), 0, t < 0.3 ? bump(t / 0.3) * 0.10 : -bell(t, 0.42, 0.8) * 0.13); p.turn('arm', 0, 0, sin(t * 34) * 0.12 * bump(t)); p.shift('body', 0, bell(t, 0.5, 0.75) * 0.03, 0); } }, // pulls off, then stops for no reason
  { model: 'hat', size: 0.56,
    move(p, t, g) { const go = g?.free ?? 0, h = hop((g?.steps ?? 0) * 2); p.shift('hips', 0, go * h.up * 0.26, 0); p.turn('hips', go * sin((g?.steps ?? 0) * PI2) * 0.12, 0, -go * (0.10 + h.up * 0.06)); brim(p, go * (h.down * 0.42 - h.up * 0.30), k => sin(t * 1.4 + k * 1.6) * 0.02); p.shift('top', 0, -go * h.down * 0.10, 0); p.turn('top', 0, 0, sin(t * 1.1) * 0.03 - go * h.up * 0.10); },
    trick(p, t) { const b = bump(t); p.shift('hips', 0, b * 0.75, 0); p.turn('hips', b * 0.4, soft(t) * 2 * PI2, 0); brim(p, sin(t * 26) * 0.22 * b + b * 0.35); p.shift('top', 0, -bell(t, 0.88, 1) * 0.08, 0); } }, // thrown up at the good bit of the song
  { model: 'brew', size: 0.60,
    move(p, t, g) { const go = g?.free ?? 0, s = (g?.steps ?? 0) * PI2, slop = sin(s + 0.9) * go; p.turn('hips', go * sin(s) * 0.17, go * sin(s) * 0.20, -(g?.push ?? 0) * 0.16 * go); p.shift('hips', 0, go * Math.abs(sin(s)) * 0.055, 0); p.turn('tea', -slop * 0.13, 0, (g?.push ?? 0) * 0.12 * go); p.turn('tag', -go * sin(s + 0.6) * 0.5 + sin(t * 1.6) * 0.05, 0, go * cos(s) * 0.25); for (const [n, k] of [['A', 0], ['B', 1.7]] as const) { p.turn(`steam${n}`, sin(t * 1.3 + k) * 0.13, sin(t * 0.8 + k) * 1.2, sin(t * 1.7 + k) * 0.12 + go * 0.5); p.shift(`steam${n}`, 0, sin(t * 1.1 + k) * 0.03, 0); } },
    trick(p, t) { const b = bump(t); p.shift('hips', 0, b * 0.32, 0); p.turn('hips', 0, 0, -b * 0.6 + sin(t * 8 * PI) * 0.07 * (1 - t) * b); p.turn('tea', 0, 0, b * 0.22); p.turn('tag', sin(t * 22) * 0.4 * b, 0, b * 0.55); p.turn('steamA', 0, t * PI2, b * 0.5); p.turn('steamB', 0, -t * PI2, b * 0.4); } }, // a sip
  { model: 'barm', size: 0.60,
    move(p, t, g) { const go = g?.free ?? 0, s = (g?.steps ?? 0) * 2, h = hop(s), idle = now(t, 7, 0.5) * 0.10 * (1 - go); p.shift('hips', 0, go * h.up * 0.12, 0); p.turn('hips', go * sin(s * PI) * 0.09, 0, -go * 0.05); p.turn('lid', 0, 0, go * (0.06 + h.up * 0.34) + idle); p.shift('lid', 0, go * (h.up * 0.03 - h.down * 0.05), 0); p.turn('chips', 0, go * sin(s * PI) * 0.12, go * h.up * 0.06); },
    trick(p, t) { const bite = Math.max(bell(t, 0.04, 0.32), bell(t, 0.32, 0.6), bell(t, 0.6, 0.94)); p.turn('lid', 0, 0, bite * 0.75); p.shift('hips', bump(t) * 0.16, bite * 0.13, 0); p.turn('hips', 0, 0, bite * 0.16); p.turn('chips', 0, sin(t * 18) * 0.10 * bump(t), bite * 0.12); } }, // calls you something with its mouth full
  { model: 'goose', size: 0.54, move: goose, trick: honk },
  { model: 'trolley', size: 0.58,
    move(p, t, g) { const go = g?.free ?? 0, s = (g?.steps ?? 0) * PI2, shake = go * (0.4 + 0.6 * (g?.speed ?? 0)); p.turn('hips', shake * sin(s * 5.3) * 0.022, go * sin(s * 0.8) * 0.17, shake * sin(s * 6.1) * 0.018); p.shift('hips', 0, shake * Math.abs(sin(s * 5)) * 0.012, go * sin(s * 0.8) * 0.03); for (const n of FEET) p.turn(`wheel${n}`, 0, n === 'FL' ? go * (sin(s * 7) * 0.9 + 0.3) : -(g?.bend ?? 0) * go * 0.6 - go * sin(s * 0.8) * 0.17, 0); for (const [n, a, b] of [['F', 0, 1], ['L', -1, 0], ['R', 1, 0]] as const) p.turn(`weed${n}`, a * (0.04 * sin(t * 1.5 + a) + shake * 0.22 * Math.abs(sin(s * 2))), 0, b * (0.04 * sin(t * 1.2) + shake * 0.2 * sin(s * 2)) - go * 0.35); },
    trick(p, t) { const b = bump(t); p.shift('hips', b * 0.3, 0, 0); p.turn('hips', sin(t * 70) * 0.03 * b, sin(t * PI2) * 0.8, 0); p.turn('wheelFL', 0, soft(t) * 3 * PI2, 0); for (const n of ['FR', 'BL', 'BR']) p.turn(`wheel${n}`, 0, sin(t * PI2) * -0.5, 0); p.turn('weedF', 0, 0, -b * 0.7); p.turn('weedL', -b * 0.6, 0, 0); p.turn('weedR', b * 0.6, 0, 0); } }, // one wheel wants to go left
  { model: 'record', size: 0.60,
    move(p, t, g) { const go = g?.free ?? 0, s = (g?.steps ?? 0) * PI2; p.turn('disc', 0, -(g ? (g.steps * 2.2) % PI2 : 0) - t * 1.1, 0); p.turn('arm', 0, sin(t * 0.55) * 0.02 - go * 0.03 * sin(s), sin(t * 3.45) * 0.006); p.shift('hips', 0, go * Math.abs(sin(s)) * 0.10, 0); p.turn('hips', go * sin(s) * 0.10, 0, go * cos(s * 2) * 0.05); },
    trick(p, t) { const back = t < 0.35 ? soft(t / 0.35) * 2.2 : 2.2 - soft((t - 0.35) / 0.65) * (2.2 + PI2); p.turn('disc', 0, back + sin(t * 60) * 0.12 * bell(t, 0, 0.35), 0); p.shift('hips', 0, bell(t, 0.3, 1) * 0.22, 0); p.turn('hips', 0, bell(t, 0.3, 1) * 0.4, 0); p.turn('arm', 0, 0, sin(t * 60) * 0.02 * bump(t)); } }, // scratched back, then on it goes
];
