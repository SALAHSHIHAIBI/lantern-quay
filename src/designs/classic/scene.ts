// Classic: a proper board on a wooden table, wooden houses, enamelled pieces and ivory dice.
import {
  BoxGeometry, CanvasTexture, ConeGeometry, CylinderGeometry, DirectionalLight, ExtrudeGeometry, Group, HemisphereLight, LatheGeometry, Mesh, MeshStandardMaterial, PlaneGeometry, Shape, SphereGeometry, SpotLight,
  TorusGeometry, Vector2, type BufferGeometry,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { TeapotGeometry } from 'three/examples/jsm/geometries/TeapotGeometry.js';
import type { Look, MakeLook, Place, Words } from '../../client/contract.ts';
import { BOARD } from '../../engine/board.ts';
import { DIE_FACES, canvas, die, join, tint, wood } from '../../client/three/parts.ts';

export const CORNER = 1.6, SIDE = 9 + 2 * CORNER, HALF = SIDE / 2, TOP = 0.16, BAR = 0.36, INK = '#1d2b25', PAPER = '#f7f1df', FIELD = '#bfdcc4';
const quarter = (i: number) => Math.floor(i / 10), isCorner = (i: number) => i % 10 === 0;
/** Turns a point given for the bottom side (x along it, z outward) to the side a space is on. */
export function place(i: number, x: number, z: number, w: number, d: number, y = TOP): Place {
  const k = i % 10, along = k ? HALF - CORNER - (k - 0.5) + x : HALF - CORNER / 2 + x, out = HALF - CORNER / 2 + z, q = quarter(i);
  const [px, pz] = [[along, out], [-out, along], [-along, -out], [out, -along]][q];
  return { x: px, y, z: pz, w, d, turn: (-q * Math.PI) / 2 };
}

// ---- What goes where on a space ----
// Everything printed is upright, whichever side it is on, and nothing ever stands on it: buildings go on the inner edge, words come
// next, and pieces have a strip of their own. On the near side pieces stand behind the words, since they would hide what is behind them.
const NEAR = 0, FAR = 2;
export const wordsAt = (i: number) => { const q = quarter(i); return q === NEAR ? place(i, 0, 0.42, 0.94, 0.74) : q === FAR ? place(i, 0, -0.06, 0.94, 0.7) : place(i, 0, 0, 0.7, 0.92); };
export function standAt(i: number, jail: boolean): Place {
  const q = quarter(i), turn = (-q * Math.PI) / 2, c = place(i, 0, 0, 0, 0); if (!isCorner(i)) return place(i, 0, q === NEAR ? -0.18 : 0.6, 0.94, 0.4);
  if (i === 10) return jail ? { x: c.x + 0.22, y: TOP, z: c.z - 0.36, w: 0.7, d: 0.9, turn } : { x: c.x - 0.56, y: TOP, z: c.z - 0.2, w: 1.1, d: 0.4, turn }; // the cell, and the path beside it
  return q % 2 ? { x: c.x, y: TOP, z: c.z - 0.34, w: 0.75, d: 1.4, turn } : { x: c.x, y: TOP, z: c.z - 0.34, w: 1.4, d: 0.75, turn };
}

// ---- The printed board ----
/** `solid` leaves out the middle, which the solid table builds itself. */
export function print(c: CanvasRenderingContext2D, S: number, w: Words, solid = false) {
  const u = S / SIDE, title = 'Josefin, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
  c.fillStyle = FIELD; c.fillRect(0, 0, S, S);
  /** The largest size up to `size` at which the words fit, broken into lines on spaces. */
  const text = (s: string, x: number, y: number, size: number, weight = 700, font = 'Figtree, sans-serif', wide = 0.92, high = 9) => {
    // Measured and drawn a hundred times larger, since browsers round the widths of tiny letters.
    const lines: string[] = [], K = 100; for (; size > 0.05; size -= 0.004) {
      lines.length = 0; c.font = `${weight} ${size * K}px ${font}`; for (const word of s.split(' ')) { const l = lines.at(-1); if (l !== undefined && c.measureText(l + ' ' + word).width <= wide * K) lines[lines.length - 1] = l + ' ' + word; else lines.push(word); }
      if (lines.length * size <= high && lines.every(l => c.measureText(l).width <= wide * K)) break;
    } c.save(); c.translate(x, y); c.scale(1 / K, 1 / K); c.strokeStyle = c.fillStyle; c.lineWidth = 1.3; // a camera thins dark letters on pale card, so they are printed a little heavier
    lines.forEach((l, k) => { const at = (k - (lines.length - 1) / 2) * size * K; c.strokeText(l, 0, at); c.fillText(l, 0, at); }); c.restore();
  };
  BOARD.forEach((b, i) => {
    c.save(); c.translate(S / 2, S / 2); c.rotate((quarter(i) * Math.PI) / 2); c.scale(u, u);
    const k = i % 10, W = k ? 1 : CORNER, x = k ? HALF - CORNER - k : HALF - CORNER, y = HALF - CORNER; c.translate(x, y);
    c.fillStyle = PAPER; c.fillRect(0, 0, W, CORNER); c.strokeStyle = INK; c.lineWidth = 0.022;
    if (b.kind === 'street') { c.fillStyle = w.groups[b.group].color; c.fillRect(0, 0, 1, BAR); c.strokeRect(0, 0, 1, BAR); }
    c.strokeRect(0, 0, W, CORNER); c.restore();
    // From here on everything is upright.
    c.save(); c.translate(S / 2, S / 2); c.scale(u, u); c.fillStyle = INK;
    if (!k) { const p = place(i, 0, 0, 0, 0); c.translate(p.x - CORNER / 2, p.z - CORNER / 2); corner(c, b.kind, w, i, text); c.restore(); return; }
    const t = wordsAt(i), low = b.kind === 'card' ? '' : b.kind === 'tax' ? `Pay\u00a0${w.money(b.amount)}` : 'price' in b ? w.money(b.price) : '';
    text(w.spaces[i], t.x, t.z - (low ? 0.12 : 0), 0.26, 800, undefined, t.w, t.d - (low ? 0.24 : 0)); if (low) text(low, t.x, t.z + t.d / 2 - 0.11, 0.23, 900, undefined, t.w);
    if (b.kind !== 'street') { const p = place(i, 0, -0.6, 0, 0); c.translate(p.x, p.z); c.scale(quarter(i) % 2 ? 0.38 : 0.5, quarter(i) % 2 ? 0.38 : 0.5);
      if (b.kind === 'station') { c.fillStyle = '#2b2f33'; train(c, 0, 0); } else if (b.kind === 'tax') { c.fillStyle = '#a87a16'; gem(c, 0, 0); } else if (b.kind === 'utility') { c.fillStyle = i === 12 ? '#d99a12' : '#2f7fb8'; if (i === 12) bolt(c, 0, 0); else drop(c, 0, 0); }
      else if (b.kind === 'card') { c.fillStyle = w.decks[b.deck].color; if (b.deck) chest(c, 0, 0); else text('?', 0, 0.05, 0.8, 800); } }
    c.restore();
  });
  if (solid) return;
  // The middle: a border, the title and the two card spots.
  c.save(); c.translate(S / 2, S / 2); c.scale(u, u); const m = HALF - CORNER; c.strokeStyle = INK; c.lineWidth = 0.03; c.strokeRect(-m, -m, 2 * m, 2 * m); c.lineWidth = 0.012; c.strokeRect(-m + 0.14, -m + 0.14, 2 * m - 0.28, 2 * m - 0.28);
  skyline(c, m);
  c.save(); c.translate(0, -2.75); c.fillStyle = '#b8312a'; c.strokeStyle = PAPER; const words = w.title.toUpperCase(); c.font = `700 1.05px ${title}`; const tw = Math.min(6.9, c.measureText(words).width), half = tw / 2 + 0.45;
  c.beginPath(); c.moveTo(-half, -0.62); c.lineTo(half, -0.62); c.lineTo(half + 0.35, 0); c.lineTo(half, 0.62); c.lineTo(-half, 0.62); c.lineTo(-half - 0.35, 0); c.closePath(); c.fill(); c.lineWidth = 0.05; c.save(); c.scale(0.965, 0.86); c.stroke(); c.restore();
  c.fillStyle = PAPER; c.font = `700 1.05px ${title}`; c.fillText(words, 0, 0.09, 6.9); c.restore();
  for (const [d, x] of [[0, -3.1], [1, 3.1]] as const) { c.save(); c.translate(x, 2.9); c.strokeStyle = w.decks[d].color; c.lineWidth = 0.035; c.setLineDash([0.12, 0.08]); c.strokeRect(-0.95, -0.62, 1.9, 1.24); c.restore(); }
  c.restore();
}
type C = CanvasRenderingContext2D;
/** The town at the bottom of the board, in three layers, with lit windows. */
function skyline(c: C, m: number) {
  const base = m - 0.14, left = -m + 0.14, wide = 2 * m - 0.28; let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  c.save(); c.beginPath(); c.rect(left, left, wide, wide); c.clip();
  const sky = c.createLinearGradient(0, -m, 0, m); sky.addColorStop(0, '#9fcbb0'); sky.addColorStop(0.55, '#cfe6cc'); sky.addColorStop(1, '#f3e3b0'); c.fillStyle = sky; c.fillRect(left, left, wide, wide);
  c.fillStyle = '#ffe9a8'; dot(c, 1.9, 1.75, 0.62); c.globalAlpha = 0.35; dot(c, 1.9, 1.75, 0.85); c.globalAlpha = 1;
  for (const [layer, [color, tall, lamp]] of ([['#9cc7ad', 2.3, 0], ['#5f9e80', 1.75, 0.25], ['#2b6b4e', 1.15, 0.6]] as const).entries()) for (let x = left - rnd() * 0.3; x < m;) {
    const w = 0.34 + rnd() * 0.42, h = tall * (0.55 + rnd() * 0.45), y = base - h, roof = rnd(); c.fillStyle = color; c.fillRect(x, y, w, h);
    if (roof < 0.35) { c.beginPath(); c.moveTo(x - 0.03, y); c.lineTo(x + w / 2, y - 0.26); c.lineTo(x + w + 0.03, y); c.fill(); } else if (roof < 0.5) c.fillRect(x + w * 0.42, y - 0.3, 0.05, 0.3); else if (roof < 0.62) { c.beginPath(); c.arc(x + w / 2, y, w * 0.4, Math.PI, 0); c.fill(); }
    c.fillStyle = '#ffe08a'; for (let wy = y + 0.12; wy < base - 0.12; wy += 0.19) for (let wx = x + 0.08; wx < x + w - 0.1; wx += 0.14) if (rnd() < lamp) { c.globalAlpha = 0.5 + rnd() * 0.5; c.fillRect(wx, wy, 0.07, 0.1); } c.globalAlpha = 1; x += w + (layer === 2 ? rnd() * 0.05 : rnd() * 0.3);
  }
  c.restore();
}
const poly = (c: C, x: number, y: number, k: number, pts: number[]) => { c.beginPath(); for (let i = 0; i < pts.length; i += 2) c.lineTo(x + pts[i] * k, y + pts[i + 1] * k); c.closePath(); c.fill(); };
const dot = (c: C, x: number, y: number, r: number) => { c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); };
function train(c: C, x: number, y: number) { c.fillRect(x - 0.36, y - 0.08, 0.5, 0.2); c.fillRect(x + 0.1, y - 0.24, 0.24, 0.36); c.fillRect(x - 0.3, y - 0.24, 0.09, 0.18); dot(c, x - 0.1, y - 0.08, 0.07); poly(c, x - 0.36, y + 0.12, 1, [0, -0.1, 0, 0.1, -0.09, 0.1]); for (const d of [-0.24, -0.04, 0.2]) dot(c, x + d, y + 0.17, 0.085); c.fillStyle = PAPER; c.fillRect(x + 0.16, y - 0.18, 0.12, 0.12); }
const bolt = (c: C, x: number, y: number) => poly(c, x, y, 0.4, [0.15, -0.9, -0.55, 0.12, -0.08, 0.12, -0.2, 0.9, 0.55, -0.22, 0.06, -0.22]);
function drop(c: C, x: number, y: number) { c.beginPath(); c.moveTo(x, y - 0.36); c.bezierCurveTo(x + 0.1, y - 0.14, x + 0.26, y, x + 0.26, y + 0.12); c.arc(x, y + 0.12, 0.26, 0, Math.PI); c.bezierCurveTo(x - 0.26, y, x - 0.1, y - 0.14, x, y - 0.36); c.fill(); }
const gem = (c: C, x: number, y: number) => { poly(c, x, y, 0.36, [-0.5, -0.6, 0.5, -0.6, 0.9, -0.15, 0, 0.8, -0.9, -0.15]); c.fillStyle = PAPER; poly(c, x, y, 0.36, [-0.28, -0.4, 0.28, -0.4, 0.42, -0.15, -0.42, -0.15]); };
function chest(c: C, x: number, y: number) { c.fillRect(x - 0.32, y - 0.02, 0.64, 0.3); c.beginPath(); c.ellipse(x, y - 0.06, 0.32, 0.2, 0, Math.PI, 0); c.fill(); c.fillStyle = '#f2c84b'; c.fillRect(x - 0.06, y - 0.08, 0.12, 0.17); }
function corner(c: C, kind: string, w: Words, i: number, text: (s: string, x: number, y: number, size: number, weight?: number, font?: string, max?: number, high?: number) => void) {
  const m = CORNER / 2;
  // Upright, with room for pieces above the words.
  const name = w.spaces[i].toUpperCase();
  if (kind === 'jail') {
    c.fillStyle = '#e8842a'; c.fillRect(0.45, 0, 1.15, 1.15); c.lineWidth = 0.022; c.strokeStyle = INK; c.strokeRect(0.45, 0, 1.15, 1.15); c.fillStyle = PAPER; c.fillRect(0.6, 0.1, 0.85, 0.75); c.strokeRect(0.6, 0.1, 0.85, 0.75);
    c.lineWidth = 0.04; for (let k = 1; k < 6; k++) { c.beginPath(); c.moveTo(0.6 + k * 0.142, 0.1); c.lineTo(0.6 + k * 0.142, 0.85); c.stroke(); } c.fillStyle = INK; text(name, 1.02, 1.01, 0.23, 800, undefined, 1); text('JUST VISITING', m, 1.4, 0.2, 800, undefined, 1.45); return;
  }
  if (kind === 'go') { c.fillStyle = '#b8312a'; poly(c, m, 0.42, 1, [-0.62, 0, -0.3, -0.24, -0.3, -0.09, 0.6, -0.09, 0.6, 0.09, -0.3, 0.09, -0.3, 0.24]); text(name, m, 1.05, 0.56, 800, undefined, 1.4); c.fillStyle = INK; text(`Collect ${w.money(200)}`, m, 1.42, 0.2, 700, undefined, 1.45); }
  else if (kind === 'parking') { c.fillStyle = '#1f6fb5'; c.beginPath(); c.roundRect(m - 0.33, 0.12, 0.66, 0.66, 0.12); c.fill(); c.fillStyle = PAPER; text('P', m, 0.48, 0.56, 800); c.fillStyle = INK; text(name, m, 1.2, 0.27, 800, undefined, 1.4, 0.65); }
  else { c.fillStyle = '#2d4a7c'; dot(c, m, 0.45, 0.35); c.fillStyle = PAPER; c.fillRect(m - 0.22, 0.38, 0.44, 0.15); c.fillStyle = INK; text(name, m, 1.2, 0.27, 800, undefined, 1.4, 0.65); }
}

// ---- The pieces, each about one unit tall, facing the player ----
export const lathe = (pts: number[], n = 40) => { const v: Vector2[] = []; for (let i = 0; i < pts.length; i += 2) v.push(new Vector2(pts[i], pts[i + 1])); if (v[0].y > v.at(-1)!.y) v.reverse(); /* from the top down it would come out inside out */ return new LatheGeometry(v, n); };
export const wedge = (pts: number[], depth: number, bevel = 0.02) => { const s = new Shape(); for (let i = 0; i < pts.length; i += 2) i ? s.lineTo(pts[i], pts[i + 1]) : s.moveTo(pts[0], pts[1]); return new ExtrudeGeometry(s, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2 }).translate(0, 0, -depth / 2); };
export const at = (x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => (g: BufferGeometry) => { g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z); };
const BRASS = '#d9a93a', CREAM = '#fff6e0', DARK = '#23282c';
export const PIECES: ((c: string) => BufferGeometry[])[] = [
  c => [ // car
    tint(new RoundedBoxGeometry(1.15, 0.3, 0.56, 3, 0.1), c, at(0, 0.32, 0)), tint(new RoundedBoxGeometry(0.58, 0.32, 0.48, 3, 0.1), c, at(-0.08, 0.57, 0)), tint(new BoxGeometry(0.44, 0.17, 0.5), '#bfe3f2', at(-0.08, 0.58, 0)), tint(new BoxGeometry(0.6, 0.16, 0.36), '#bfe3f2', at(-0.08, 0.58, 0)),
    ...[-0.34, 0.34].flatMap(x => [-0.27, 0.27].flatMap(z => [tint(new CylinderGeometry(0.17, 0.17, 0.12, 20), DARK, at(x, 0.17, z, Math.PI / 2)), tint(new CylinderGeometry(0.08, 0.08, 0.14, 14), BRASS, at(x, 0.17, z, Math.PI / 2))])),
    ...[-0.17, 0.17].map(z => tint(new SphereGeometry(0.06, 12, 8), CREAM, at(0.57, 0.36, z)))],
  c => [ // boat
    tint(wedge([-0.55, 0.3, -0.38, 0.02, 0.36, 0.02, 0.62, 0.34], 0.34, 0.05), c), tint(new BoxGeometry(0.85, 0.04, 0.3), '#c98f52', at(0, 0.33, 0)), tint(new CylinderGeometry(0.028, 0.028, 0.95, 10), '#8a5b2e', at(0, 0.78, 0)),
    tint(wedge([0.05, 0.42, 0.05, 1.18, 0.56, 0.42], 0.02, 0.008), CREAM), tint(wedge([-0.05, 0.42, -0.05, 1.05, -0.44, 0.42], 0.02, 0.008), c)],
  c => [tint(lathe([0, 0.76, 0.2, 0.75, 0.33, 0.66, 0.37, 0.48, 0.37, 0.16, 0.56, 0.13, 0.66, 0.2, 0.68, 0.17, 0.58, 0.07, 0.34, 0.06, 0, 0.06]), c), tint(new CylinderGeometry(0.382, 0.386, 0.13, 40, 1, true), '#b8312a', at(0, 0.24, 0)), tint(new BoxGeometry(0.05, 0.12, 0.16), '#8f231d', at(0.38, 0.24, 0))], // hat
  c => [tint(new TeapotGeometry(0.36, 8), c, at(0, 0.42, 0)), tint(new SphereGeometry(0.075, 14, 10), BRASS, at(0, 0.82, 0))], // teapot
  c => [tint(lathe([0, 0.86, 0.14, 0.84, 0.25, 0.72, 0.3, 0.42, 0.4, 0.22, 0.5, 0.14, 0.5, 0.1, 0.44, 0.1, 0, 0.3]), c), tint(new TorusGeometry(0.09, 0.03, 10, 20), c, at(0, 0.93, 0)), tint(new SphereGeometry(0.1, 14, 10), '#8a5b2e', at(0, 0.1, 0)), tint(new TorusGeometry(0.31, 0.018, 8, 36), '#b8312a', at(0, 0.42, 0, Math.PI / 2))], // bell
  c => [ // duck
    tint(new SphereGeometry(0.4, 24, 16).scale(1.15, 0.78, 0.85), c, at(0, 0.32, 0)), tint(new ConeGeometry(0.17, 0.32, 14), c, at(-0.47, 0.46, 0, 0, 0, 0.9)), tint(new SphereGeometry(0.25, 20, 14), c, at(0.24, 0.75, 0)), tint(new ConeGeometry(0.11, 0.24, 14).scale(1, 1, 1.35), '#ee8a1d', at(0.54, 0.72, 0, 0, 0, -Math.PI / 2)),
    ...[-1, 1].flatMap(s => [tint(new SphereGeometry(0.035, 10, 8), DARK, at(0.4, 0.83, s * 0.15)), tint(new SphereGeometry(0.2, 16, 10).scale(1.3, 0.75, 0.4), '#dcd6c2', at(-0.06, 0.38, s * 0.3))])],
  c => [ // crown
    tint(new CylinderGeometry(0.42, 0.4, 0.2, 40), c, at(0, 0.16, 0)), tint(new TorusGeometry(0.41, 0.04, 10, 40), BRASS, at(0, 0.07, 0, Math.PI / 2)), tint(new TorusGeometry(0.42, 0.04, 10, 40), BRASS, at(0, 0.27, 0, Math.PI / 2)), tint(lathe([0, 0.55, 0.2, 0.5, 0.33, 0.36, 0.37, 0.26]), '#5c2a7c'),
    ...Array.from({ length: 6 }, (_, k) => k * (Math.PI / 3)).flatMap(a => [tint(new ConeGeometry(0.13, 0.46, 4), BRASS, at(Math.cos(a) * 0.4, 0.5, Math.sin(a) * 0.4)), tint(new SphereGeometry(0.06, 12, 8), '#d0342c', at(Math.cos(a) * 0.4, 0.75, Math.sin(a) * 0.4))])],
  c => [ // umbrella
    ...Array.from({ length: 8 }, (_, k) => tint(new SphereGeometry(0.55, 4, 10, (k * Math.PI) / 4, Math.PI / 4, 0, Math.PI / 2).scale(1, 0.72, 1), k % 2 ? CREAM : c, at(0, 0.62, 0))), tint(new CylinderGeometry(0.03, 0.03, 0.95, 10), '#8a5b2e', at(0, 0.56, 0)), tint(new ConeGeometry(0.04, 0.12, 10), BRASS, at(0, 1.07, 0)), tint(new TorusGeometry(0.1, 0.03, 8, 16, Math.PI), '#8a5b2e', at(0.1, 0.1, 0, 0, 0, Math.PI))],
];

/** A pool of warm light over the board, fading into a dark room. */
function lamp() { const l = new SpotLight('#ffd9a0', 520, 60, 0.62, 0.95, 2); l.position.set(0, 17, 1); l.target.position.set(0, 0, 0); return l; }
/** What people leave around a board: a mug of tea and piles of banknotes. */
function props() {
  const notes = ['#e8d9f0', '#f6e3a1', '#bfe3c6', '#f3c0b4', '#bcd9ee'], y = -0.18;
  return join([
    ...notes.flatMap((n, k) => Array.from({ length: 4 }, (_, j) => tint(new BoxGeometry(1.5, 0.03, 0.8), n, at(-3.6 + k * 1.75, y + 0.02 + j * 0.034, 7.55, 0, ((j * 5 + k * 3) % 4 - 1.5) * 0.035)))),
    tint(lathe([0, 0.02, 0.5, 0.02, 0.56, 0.1, 0.56, 1.1, 0.5, 1.12, 0.48, 1.05, 0.48, 0.92, 0, 0.92]), '#e9e2d0', at(5.2, y, -7.75)), tint(new CylinderGeometry(0.47, 0.47, 0.02, 32), '#7a4420', at(5.2, y + 0.95, -7.75)), tint(new TorusGeometry(0.3, 0.07, 12, 24), '#e9e2d0', at(5.85, y + 0.58, -7.75)),
    tint(lathe([0, 0, 0.95, 0, 1, 0.04, 0.95, 0.08, 0, 0.05]), '#8f2f27', at(5.2, y, -7.75)),
  ], { roughness: 0.6 });
}

const make: MakeLook = async words => {
  await Promise.all(['700 40px Figtree', '800 40px Figtree', '900 40px Figtree', '700 40px Josefin', '600 40px Josefin', '500 40px Josefin'].map(f => document.fonts.load(f, 'A£'))).catch(() => {});
  const lift = new Group();
  const house = { geometry: tint(wedge([-0.105, 0, 0.105, 0, 0.105, 0.13, 0, 0.235, -0.105, 0.13], 0.19, 0.012), '#fff').translate(0, 0.012, 0), material: new MeshStandardMaterial({ color: '#23874c', roughness: 0.4 }) };
  const hotel = { geometry: tint(wedge([-0.23, 0, 0.23, 0, 0.23, 0.22, 0.12, 0.34, -0.12, 0.34, -0.23, 0.22], 0.22, 0.014), '#fff').translate(0, 0.014, 0), material: new MeshStandardMaterial({ color: '#c42b22', roughness: 0.4 }) };
  const look: Look = {
    build(scene, sharp) {
      const S = sharp ? 4096 : 2048, map = canvas(S, S, c => print(c, S, words)) as CanvasTexture; map.anisotropy = 16;
      const table = new Mesh(new PlaneGeometry(90, 90), new MeshStandardMaterial({ map: wood('#6d4022', '#2a1408', 6), roughness: 0.62 })); table.rotation.x = -Math.PI / 2; table.position.y = -0.18; table.receiveShadow = true;
      const top = new Mesh(new PlaneGeometry(SIDE, SIDE), new MeshStandardMaterial({ map, roughness: 0.72 })); top.rotation.x = -Math.PI / 2; top.position.y = TOP; top.receiveShadow = true;
      const rim = new Mesh(new RoundedBoxGeometry(SIDE + 0.34, 0.33, SIDE + 0.34, 3, 0.09), new MeshStandardMaterial({ color: '#173d2c', roughness: 0.5 })); rim.position.y = TOP - 0.17; rim.castShadow = rim.receiveShadow = true;
      const decks = join([0, 1].flatMap(d => Array.from({ length: 5 }, (_, k) => tint(new RoundedBoxGeometry(1.7, 0.05, 1.05, 1, 0.02), k === 4 ? words.decks[d].color : k % 2 ? '#fffaf0' : '#e6dcc4', at((d ? 1 : -1) * 3.1, TOP + 0.03 + k * 0.052, 2.9, 0, (((k * 7) % 5) - 2) * 0.012)))), { roughness: 0.6 });
      const sun = new DirectionalLight('#ffedcf', 2.1); sun.position.set(-7, 15, 6); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 4, far: 32 }); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.02; sun.shadow.radius = 3;
      scene.add(lift, table, rim, top, decks, sun, new HemisphereLight('#fff6e6', '#4a3423', 0.42), lamp(), props());
    },
    stand: standAt,
    area: i => (isCorner(i) ? place(i, 0, 0, CORNER, CORNER) : place(i, 0, 0, 1, CORNER)),
    token(t) { const m = join(PIECES[t](words.tokens[t].color), { roughness: 0.28, metalness: 0.25 }); m.geometry.scale(0.5, 0.5, 0.5); const g = new Group(); g.add(m); return g; },
    site: (i, k) => place(i, k === 'hotel' ? 0 : (k - 1.5) * 0.236, -CORNER / 2 + BAR / 2, 0.2, 0.2),
    house, hotel,
    marker: { geometry: new RoundedBoxGeometry(0.72, 0.07, 0.13, 2, 0.03), material: new MeshStandardMaterial({ roughness: 0.35 }) },
    markerAt: i => place(i, 0, CORNER / 2 + 0.085, 0.72, 0.13, TOP + 0.03),
    dice: { make: () => die(0.62, '#fffaf0', '#20262b', '#b8312a'), size: 0.62, faces: DIE_FACES, tray: { x: 0, y: TOP, z: 0.35, w: 6.4, d: 4, turn: 0 }, gravity: 42, bounce: 0.38 },
    step(o, a, b, t, high) { o.position.lerpVectors(a, b, t); o.position.y += Math.sin(t * Math.PI) * 0.45 * high; o.scale.y = 1 + Math.sin(t * Math.PI) * 0.12 - (t > 0.92 || t < 0.08 ? 0.1 : 0); if (t >= 1) o.scale.y = 1; },
    stepMs: 230, corners: [[-6.35, 0, -6.35], [6.35, 0, -6.35], [-6.35, 0, 6.35], [6.35, 0, 6.35]], angle: [0, 1, 0.8], follow: 14,
  };
  return look;
};
export default make;
/** The same design as a solid table, loaded only by screens that show it. */
export const solid = async (words: Words) => (await import('./solid.ts')).solid(words);
/** Its pieces as characters, for choosing one and for the line-up. */
export const cast = async (words: Words) => (await import('./cast.ts')).cast(words);
