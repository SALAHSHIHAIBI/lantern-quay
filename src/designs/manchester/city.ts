// The middle of the board: a small Manchester that never sits still. Each part of town stands next to the side of the board that sells it:
// terraces and markets at the front, students, curry and Canal Street on the left, warehouses, viaducts and the Quays at the back, the leafy south on the right.
// Everything is low at the edges and tall only in the middle, so that no building hides a space. The square in front of the towers is kept clear for the dice.
import {
  BoxGeometry, BufferAttribute, Color, ConeGeometry, CylinderGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, PlaneGeometry, Quaternion, RepeatWrapping, SphereGeometry, TorusGeometry, Vector3, type BufferGeometry, type Material,
  Bone, Euler, Skeleton, SkinnedMesh,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Words } from '../../client/contract.ts';
import { canvas, join, tint } from '../../client/three/parts.ts';
import { BEE, BRICK, STONE, TEXT, bee, dice, hexagon, mark } from './print.ts';
import { CREAM, DARK, PIECES, RED, ROOF, STEEL, at, ball, box, hum, lathe, library, rod, soft, tree, wedge, wheel, wire, type G } from './shapes.ts';

/** Half the width of the middle. */
export const IN = 4.5;
/** Where the dice land: inside the tram loop. */
export const SQUARE = { x: 0, z: 1.3, w: 5, d: 3.1 };
/** The flat roofs that hold the two decks. */
export const ROOFS = [[-3.66, -0.72], [3.66, -0.72]] as const, ROOF_Y = 0.34;
const WARM = ['#ffd98a', '#ffe7b0', '#ffc766'], GRASS = '#6f9a58', PAVE = '#a9a69b', ROAD = '#4a5157', WATER = '#3f86a3', LAMPS = ['#ff4fa0', '#38d6c4', '#ffb02e', '#7c6bff', '#ff5a3c', '#45c4ff'], RAINBOW = ['#e0332e', '#f0882a', '#f4d03a', '#3aa655', '#2f6fc4', '#7d45a8'];
const TAU = Math.PI * 2, ease = (t: number) => t * t * (3 - 2 * t), clamp = (t: number) => Math.max(0, Math.min(1, t));

/** Moves finished shapes to their place in town. */
const put = (parts: G[], x: number, z: number, ry = 0, s = 1, y = 0) => parts.map(g => g.scale(s, s, s).rotateY(ry).translate(x, y, z));
const pane = (c: string, w: number, h: number, x: number, y: number, z: number, ry = 0) => tint(new PlaneGeometry(w, h), c, g => { g.rotateY(ry).translate(x, y, z); });

/** What is up on a flat roof: a darker middle inside the parapet, vents and a skylight. The everyday view is from high up. */
const flat = (x: number, y: number, z: number, w: number, d: number, c = '#8b8f8d') => [box(w - 0.05, 0.004, d - 0.05, c, x, y, z), box(w * 0.24, 0.04, d * 0.26, '#c4cacc', x - w * 0.2, y, z - d * 0.14), box(w * 0.16, 0.025, d * 0.34, '#7fb0c4', x + w * 0.2, y, z + d * 0.08), rod(0.016, 0.05, STEEL, x + w * 0.06, y, z - d * 0.2)];
/** Shapes sorted by how they take the light: matt, glass, or lit from inside. */
class Town {
  matt: G[] = []; glass: G[] = []; lit: G[] = []; private rnd = dice(41);
  /** Rows of windows on all four sides of a block. `how` is how many are lit. */
  windows(x: number, z: number, w: number, d: number, y: number, h: number, rows: number, gap: number, how: number, size = 0.6) {
    for (let side = 0; side < 4; side++) {
      const long = side % 2 ? d : w, n = Math.max(1, Math.round(long / gap)), a = (side * Math.PI) / 2, out = (side % 2 ? w : d) / 2 + 0.004;
      for (let r = 0; r < rows; r++) for (let k = 0; k < n; k++) { const s = ((k + 0.5) / n - 0.5) * long, on = this.rnd() < how; (on ? this.lit : this.matt).push(pane(on ? WARM[Math.floor(this.rnd() * 3)] : '#3a4750', (long / n) * size, (h / rows) * 0.58, x + Math.cos(a) * s + Math.sin(a) * out, y + ((r + 0.5) * h) / rows, z - Math.sin(a) * s + Math.cos(a) * out, a)); }
    }
  }
  block(x: number, z: number, w: number, h: number, d: number, c: string, o: { rows?: number; gap?: number; how?: number; roof?: string; glass?: boolean } = {}) {
    (o.glass ? this.glass : this.matt).push(box(w, h, d, c, x, 0, z)); this.matt.push(box(w + 0.03, 0.03, d + 0.03, o.roof ?? '#d3cec0', x, h, z), ...flat(x, h + 0.03, z, w, d, o.roof ? '#a9b3b6' : undefined)); this.windows(x, z, w, d, 0.04, h - 0.07, o.rows ?? Math.max(1, Math.round(h / 0.14)), o.gap ?? 0.12, o.how ?? 0.5);
  }
  /** Terraced houses facing the camera. `rough` streets have boards over some windows. */
  terrace(x: number, z: number, n: number, wall: string, doors: string[], rough = 0, w = 0.4) {
    const h = 0.34, d = 0.34, wide = n * w; this.matt.push(box(wide, h, d, wall, x, 0, z), tint(wedge([-d / 2 - 0.03, 0, d / 2 + 0.03, 0, 0, 0.17], wide, 0.004), rough ? '#565d63' : ROOF, at(x, h, z, 0, Math.PI / 2)), box(wide, 0.02, 0.012, STONE, x, 0.17, z + d / 2));
    for (let k = 0; k < n; k++) {
      const X = x + (k - (n - 1) / 2) * w, f = z + d / 2 + 0.006, shut = this.rnd() < rough; this.matt.push(box(0.09, 0.17, 0.012, doors[k % doors.length], X - 0.11, 0, f), box(0.11, 0.015, 0.03, STONE, X - 0.11, 0.17, f), box(0.08, 0.13, 0.08, '#7d3324', X + 0.13, h + 0.09, z), ...[-0.018, 0.018].map(s => rod(0.013, 0.045, '#d58a5a', X + 0.13 + s, h + 0.22, z)));
      for (const [px, py, pw, ph] of [[0.07, 0.095, 0.13, 0.11], [-0.1, 0.255, 0.1, 0.1], [0.09, 0.255, 0.1, 0.1]]) { this.matt.push(box(pw + 0.025, 0.014, 0.02, STONE, X + px, py - ph / 2 - 0.014, f)); if (shut) this.matt.push(pane('#b98f5c', pw, ph, X + px, py, f + 0.004), box(pw * 1.05, 0.012, 0.004, '#7f5f3a', X + px, py - 0.006, f + 0.006)); else (this.rnd() < 0.7 ? this.lit : this.matt).push(pane(this.rnd() < 0.7 ? WARM[k % 3] : '#4a5860', pw, ph, X + px, py, f + 0.004)); }
    }
  }
  /** A house in the leafy south: gables, a bay window, a hedge and a tree. */
  villa(x: number, z: number, wall: string, roof: string, door: string) {
    this.matt.push(box(0.5, 0.3, 0.36, wall, x, 0, z), tint(new ConeGeometry(0.42, 0.2, 4).rotateY(Math.PI / 4).scale(0.98, 1, 0.76), roof, at(x, 0.4, z)), box(0.17, 0.34, 0.07, '#f4efe2', x - 0.12, 0, z + 0.2), tint(wedge([-0.11, 0, 0.11, 0, 0, 0.11], 0.1, 0.003), roof, at(x - 0.12, 0.34, z + 0.18)), box(0.08, 0.15, 0.012, door, x + 0.05, 0, z + 0.186), box(0.07, 0.15, 0.07, '#a2583f', x + 0.16, 0.38, z), box(0.24, 0.07, 0.05, '#477a3d', x + 0.2, 0, z + 0.33), box(0.18, 0.07, 0.05, '#477a3d', x - 0.17, 0, z + 0.33));
    for (const [px, py, off] of [[-0.12, 0.09, 0.238], [-0.12, 0.25, 0.238], [0.16, 0.09, 0.184], [0.12, 0.23, 0.184]]) this.lit.push(pane(WARM[1], 0.12, 0.08, x + px, py, z + off));
  }
  /** A shop with a lit front and a sign over it. */
  shop(x: number, z: number, w: number, h: number, wall: string, front: string, awning?: string) {
    this.matt.push(box(w, h, 0.34, wall, x, 0, z), box(w + 0.02, 0.03, 0.37, STONE, x, h, z), ...flat(x, h + 0.03, z, w, 0.34, '#9a8f86')); this.lit.push(pane(front, w * 0.8, 0.13, x, 0.085, z + 0.176)); for (const s of [-0.24, 0.24]) this.lit.push(pane(WARM[0], w * 0.24, 0.09, x + s * w, h - 0.08, z + 0.176));
    if (awning) for (let k = 0; k < 6; k++) this.matt.push(tint(new BoxGeometry(w / 6, 0.012, 0.13), k % 2 ? STONE : awning, at(x + ((k + 0.5) / 6 - 0.5) * w, 0.185, z + 0.22, 0.45)));
  }
}

/** A closed way round a rectangle with round corners. */
function loop(x0: number, x1: number, z0: number, z1: number, r: number) {
  const pts: [number, number][] = []; for (const [cx, cz, a] of [[x1 - r, z1 - r, 0], [x0 + r, z1 - r, 1], [x0 + r, z0 + r, 2], [x1 - r, z0 + r, 3]]) for (let k = 0; k <= 8; k++) { const t = ((a + k / 8) * Math.PI) / 2; pts.push([cx + Math.cos(t) * r, cz + Math.sin(t) * r]); }
  pts.push(pts[0]); const far = [0]; for (let i = 1; i < pts.length; i++) far.push(far[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); const len = far[far.length - 1];
  return { pts, len, at(s: number): [number, number, number] { s = ((s % len) + len) % len; let i = 1; while (far[i] < s) i++; const [a, b] = [pts[i - 1], pts[i]], t = (s - far[i - 1]) / (far[i] - far[i - 1] || 1); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, Math.atan2(-(b[1] - a[1]), b[0] - a[0])]; } };
}
const RAILS = loop(-2.78, 2.78, -0.46, 3.08, 0.42), STREET = loop(-2.99, 2.99, -0.68, 3.3, 0.5);

/** Everything flat: roads, rails, grass, water's edge, and the paved square with the name of the game. */
function ground(w: Words, shade?: CanvasImageSource) {
  const S = 3072, u = S / (IN * 2), rnd = dice(5);
  return canvas(S, S, c => {
    c.save(); c.scale(u, u); c.translate(IN, IN); const r = (color: string, x0: number, z0: number, x1: number, z1: number, q = 0) => { c.fillStyle = color; c.beginPath(); c.roundRect(x0, z0, x1 - x0, z1 - z0, q); c.fill(); };
    r(PAVE, -IN, -IN, IN, IN); r('#8d8a81', -IN, 3.3, 3, IN); r('#b8a99a', -IN, -2.2, -3, 3.4); r('#b3b4ae', -3, -3.1, 3, -0.6); r('#a99d92', -IN, -IN, -2.3, -2.4); r('#7fa765', 3.05, -2.1, IN, 2.85); r('#c9c3b4', 3.05, 2.95, IN, IN); r('#7fa765', -IN, -IN, -3.75, -3.7, 0.2);
    for (let k = 0; k < 1500; k++) { c.fillStyle = rnd() < 0.5 ? '#ffffff14' : '#0000000f'; c.fillRect(-IN + rnd() * 9, -IN + rnd() * 9, 0.05 + rnd() * 0.1, 0.05 + rnd() * 0.08); }
    const way = (color: string, wide: number, l: typeof RAILS, dash: number[] = []) => { c.strokeStyle = color; c.lineWidth = wide; c.setLineDash(dash); c.beginPath(); l.pts.forEach(([x, z], i) => (i ? c.lineTo(x, z) : c.moveTo(x, z))); c.closePath(); c.stroke(); c.setLineDash([]); }, line = (color: string, wide: number, pts: number[], dash: number[] = []) => { c.strokeStyle = color; c.lineWidth = wide; c.setLineDash(dash); c.beginPath(); for (let i = 0; i < pts.length; i += 2) i ? c.lineTo(pts[i], pts[i + 1]) : c.moveTo(pts[0], pts[1]); c.stroke(); c.setLineDash([]); };
    way(ROAD, 0.42, STREET); line(ROAD, 0.22, [-IN, 1.42, -3, 1.42]); line(ROAD, 0.22, [3, 1.42, IN, 1.42]); line(ROAD, 0.22, [-IN, -2.62, 3.1, -2.62]);
    r('#5d666c', -2.62, -0.28, 2.62, 2.9, 0.3); // the square: slate setts with a pale edge
    c.save(); c.beginPath(); c.roundRect(-2.56, -0.22, 5.12, 3.06, 0.26); c.clip(); for (let z = -0.22, n = 0; z < 2.9; z += 0.14, n++) for (let x = -2.6 - (n % 2) * 0.1; x < 2.6;) { const wide = 0.19 + rnd() * 0.07; c.fillStyle = `hsl(${205 + rnd() * 10} ${9 + rnd() * 4}% ${43 + rnd() * 6}%)`; c.fillRect(x + 0.007, z + 0.007, wide - 0.014, 0.126); x += wide; } c.restore();
    c.strokeStyle = STONE; c.lineWidth = 0.035; c.beginPath(); c.roundRect(-2.54, -0.2, 5.08, 3.02, 0.24); c.stroke();
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = STONE; mark(c, w.title.toUpperCase(), 0, 0.22, 0.48, 4.5); c.fillStyle = BEE; c.letterSpacing = '0.14px'; mark(c, 'MANCHESTER', 0.07, 0.66, 0.27, 3.4); c.letterSpacing = '0px';
    c.save(); c.translate(0, 1.83); hexagon(c, 0, 0, 0.8); c.fillStyle = '#2b3338'; c.fill(); c.strokeStyle = BEE; c.lineWidth = 0.05; c.stroke(); bee(c, 0, 0, 0.55, BEE, '#101315', '#e8f0f2'); c.restore();
    way('#7a7e80', 0.24, RAILS); for (const s of [-0.055, 0.055]) { const l = loop(-2.78 - s, 2.78 + s, -0.46 - s, 3.08 + s, 0.42 + s); way('#e3e6e6', 0.018, l); }
    for (const [x, z] of [[-1.4, 3.3], [1.4, 3.3], [0, -0.68]]) for (let k = -3; k <= 3; k++) r('#f0ede2', x + k * 0.075 - 0.022, z - 0.17, x + k * 0.075 + 0.022, z + 0.17); // zebra crossings
    r('#5a9c55', -0.28, 3.56, 0.86, 4.16, 0.04); c.strokeStyle = '#ffffffc0'; c.lineWidth = 0.016; c.strokeRect(-0.23, 3.61, 1.04, 0.5); c.beginPath(); c.moveTo(0.29, 3.61); c.lineTo(0.29, 4.11); c.stroke(); c.beginPath(); c.arc(0.29, 3.86, 0.1, 0, 7); c.stroke(); // the cage
    if (shade) { c.globalCompositeOperation = 'multiply'; c.drawImage(shade, -IN, -IN, IN * 2, IN * 2); c.globalCompositeOperation = 'source-over'; }
    c.restore();
  });
}
/** Ripples for the canals and the Quays. */
function ripples() { const rnd = dice(77), t = canvas(512, 512, c => { c.fillStyle = WATER; c.fillRect(0, 0, 512, 512); for (let k = 0; k < 260; k++) { const x = rnd() * 512, y = rnd() * 512, l = 20 + rnd() * 60; c.strokeStyle = rnd() < 0.5 ? '#9fd6e6' : '#2a6680'; c.globalAlpha = 0.15 + rnd() * 0.4; c.lineWidth = 2 + rnd() * 3; for (const o of [0, -512]) { c.beginPath(); c.moveTo(x + o, y); c.quadraticCurveTo(x + o + l / 2, y - 7, x + o + l, y); c.stroke(); } } }); t.wrapS = t.wrapT = RepeatWrapping; return t; }

/** What stands about in the streets. */
function street(t: Town) {
  for (const x of [-2.75, -1.65, 1.95, 2.8]) t.matt.push(rod(0.014, 0.3, '#8a7350', x, 0, 3.62)); for (const [a, b] of [[-2.75, -1.65], [1.95, 2.8]]) { t.matt.push(wire('#e8e4d8', 0.006, [a, 0.29, 3.62], [(a + b) / 2, 0.25, 3.62], [b, 0.29, 3.62])); [STONE, '#c4312a', '#5f8fc4', '#f0c75a', STONE].forEach((c, k) => t.matt.push(box(0.1, 0.13, 0.01, c, a + 0.17 + k * ((b - a - 0.3) / 4.4), 0.13, 3.62))); }
  ['#c4312a', '#2c8a5a', '#2f6fc4'].forEach((c, k) => { const x = -1.28 + k * 0.36, z = 3.88; for (const s of [-0.14, 0.14]) t.matt.push(rod(0.01, 0.26, STEEL, x + s, 0, z + 0.12), rod(0.01, 0.3, STEEL, x + s, 0, z - 0.12)); for (let n = 0; n < 5; n++) t.matt.push(tint(new BoxGeometry(0.066, 0.012, 0.36), n % 2 ? STONE : c, at(x + (n - 2) * 0.066, 0.29, z, 0.2))); t.matt.push(box(0.29, 0.1, 0.16, '#8a6a45', x, 0, z)); for (let n = 0; n < 8; n++) t.matt.push(ball(0.026, ['#e8882a', '#d6332e', '#7fb23f', '#f0c930'][(n + k) % 4], x - 0.105 + (n % 4) * 0.07, 0.115, z + (n < 4 ? 0.04 : -0.04))); });
  for (const x of [-0.27, 0.85]) for (let k = 0; k < 4; k++) t.matt.push(rod(0.008, 0.2, STEEL, x, 0, 3.57 + k * 0.195)); for (let k = 0; k < 8; k++) t.matt.push(rod(0.008, 0.2, STEEL, -0.27 + k * 0.16, 0, 3.57)); t.matt.push(box(1.13, 0.012, 0.012, STEEL, 0.29, 0.2, 3.57), ...[-0.27, 0.85].map(x => box(0.012, 0.012, 0.6, STEEL, x, 0.2, 3.865)));
  t.matt.push(...put([soft(0.24, 0.08, 0.1, 0.02, '#7d5a78', 0, 0.03), box(0.24, 0.1, 0.04, '#7d5a78', 0, 0.06, -0.05)], 1.86, 4.19, 0.25), ...[[-2.78, '#2f7a4a'], [-1.5, '#8a5a2b'], [1.75, '#3b4247'], [2.9, '#2f6fc4'], [2.98, '#8a5a2b']].flatMap(([x, c]) => [box(0.06, 0.1, 0.06, c as string, x as number, 0, 4.17), box(0.065, 0.015, 0.07, DARK, x as number, 0.1, 4.17)]));
  for (const z of [-1.7, -1.24]) { t.matt.push(box(1.42, 0.05, 0.03, STONE, -3.75, 0, z)); for (let k = 0; k < 9; k++) t.matt.push(rod(0.007, 0.1, DARK, -4.43 + k * 0.17, 0.05, z)); t.matt.push(box(1.42, 0.01, 0.01, DARK, -3.75, 0.15, z)); }
  for (const z of [-1.72, -1.22]) for (let k = 0; k < 12; k++) t.matt.push(tint(new ConeGeometry(0.034, 0.085, 3).rotateX(Math.PI), RAINBOW[k % 6], at(-4.38 + k * 0.115, 0.42 - Math.sin((k / 11) * Math.PI) * 0.07, z))); for (const x of [-4.44, -3.06]) for (const z of [-1.72, -1.22]) t.matt.push(rod(0.013, 0.46, DARK, x, 0, z));
  for (const [x, z] of [[-2.52, 0.6], [-2.52, 2], [2.52, 0.6], [2.52, 2], [-1.3, -0.24], [1.3, -0.24]]) { t.matt.push(rod(0.012, 0.32, DARK, x, 0, z)); t.lit.push(ball(0.032, '#fff0bf', x, 0.33, z)); }
  t.matt.push(box(2.0, 0.05, 0.5, '#c9c5b8', 3.2, 0, -4.12), box(4, 0.06, 0.05, '#c9c5b8', 2.5, 0, -2.86)); // quayside
  for (const [x, c] of [[3.45, '#e8ddb8'], [3.95, '#d9775a']] as const) t.matt.push(rod(0.01, 0.17, DARK, x, 0, -1.28), tint(new ConeGeometry(0.12, 0.06, 8), c, at(x, 0.19, -1.28)), rod(0.05, 0.07, '#8a6a45', x, 0, -1.28));
  t.matt.push(tint(lathe([0, 0, 0.34, 0, 0.35, 0.012, 0, 0.016]), '#6fb0c8', g => { g.scale(1.1, 1, 0.62).translate(3.85, 0.002, 2.72); }));
}
function buildings(t: Town) {
  // ---- The front: Levenshulme, Moston, Longsight, Gorton and Harpurhey ----
  t.terrace(-2.2, 3.92, 3, RED, ['#2d5a7a', '#7a2d2d', '#3c6b45'], 0.2, 0.42); t.terrace(2.36, 3.92, 3, '#8c4432', ['#6b6b66', '#7a4b2a'], 0.62, 0.4);
  { const x = 1.36, z = 3.86; t.matt.push(box(0.34, 0.42, 0.4, '#a5553c', x, 0, z), tint(wedge([-0.2, 0, 0.2, 0, 0, 0.26], 0.42, 0.004), ROOF, at(x, 0.42, z)), tint(wedge([-0.17, 0, 0.17, 0, 0, 0.22], 0.012, 0.002), '#b8674c', at(x, 0.42, z + 0.212)), box(0.05, 0.12, 0.05, '#c9b48c', x, 0.66, z + 0.18), tint(new ConeGeometry(0.045, 0.14, 4), ROOF, at(x, 0.84, z + 0.18)), box(0.1, 0.18, 0.012, '#4a2f22', x, 0, z + 0.204), ...[-0.15, 0.15].map(s => box(0.035, 0.46, 0.05, '#c9b48c', x + s, 0, z + 0.2))); t.lit.push(tint(new CylinderGeometry(0.065, 0.065, 0.01, 18), '#9ad0ff', at(x, 0.42, z + 0.216, Math.PI / 2)), ...[-0.08, 0.08].map(s => pane('#ffcf6a', 0.05, 0.14, x + s, 0.27, z + 0.206))); } // Gorton's monastery
  // Strangeways, next to its own corner
  { const x = -3.86, z = 3.86; for (let k = 0; k < 5; k++) { const a = -0.5 + (k * TAU) / 5; t.matt.push(...put([box(0.42, 0.24, 0.16, '#9a4632', 0.27), tint(wedge([-0.1, 0, 0.1, 0, 0, 0.08], 0.42, 0.003), ROOF, at(0.27, 0.24, 0, 0, Math.PI / 2))], x, z, a)); } t.matt.push(rod(0.17, 0.36, '#9a4632', x, 0, z, 0.17, 10), tint(new ConeGeometry(0.2, 0.14, 10), ROOF, at(x, 0.43, z)), rod(0.075, 0.85, '#b0523a', x + 0.42, 0, z - 0.36, 0.055, 8), rod(0.055, 0.04, '#e0cba6', x + 0.42, 0.82, z - 0.36, 0.085, 8), rod(0.066, 0.11, '#b0523a', x + 0.42, 0.86, z - 0.36, 0.066, 8), tint(new ConeGeometry(0.075, 0.15, 8), ROOF, at(x + 0.42, 1.04, z - 0.36))); }
  // ---- The left: students, the Curry Mile, Chinatown, Canal Street ----
  t.shop(-4.17, 1.98, 0.42, 0.42, '#8c4432', '#ffe7a0', '#c4312a'); t.shop(-3.73, 1.98, 0.42, 0.48, '#d9c7a4', '#ffd070', '#2c8a5a'); t.shop(-3.29, 1.98, 0.42, 0.4, '#9a4a36', '#fff0b8', '#7443a8');
  { const x = -3.7, z = 0.62, red = '#c22a22', gold = '#eab93a', jade = '#2f8a5c'; for (const [s, h] of [[-0.56, 0.4], [-0.27, 0.56], [0.27, 0.56], [0.56, 0.4]]) t.matt.push(rod(0.034, h, red, x + s, 0, z), box(0.1, 0.05, 0.1, STONE, x + s, 0, z)); const roof = (w: number, y: number, X: number) => { t.matt.push(box(w, 0.05, 0.07, gold, X, y - 0.06, z), tint(wedge([-0.15, 0, 0.15, 0, 0.04, 0.09, -0.04, 0.09], w, 0.006), jade, at(X, y, z, 0, Math.PI / 2)), ...[-1, 1].map(s => tint(new ConeGeometry(0.03, 0.14, 6), gold, at(X + s * (w / 2 + 0.02), y + 0.06, z, 0, 0, -s * 0.9)))); }; roof(0.72, 0.6, x); roof(0.34, 0.42, x - 0.47); roof(0.34, 0.42, x + 0.47); t.matt.push(box(0.5, 0.1, 0.04, red, x, 0.45, z)); t.lit.push(pane('#ffd75a', 0.34, 0.06, x, 0.5, z + 0.022), ...[-0.42, -0.14, 0.14, 0.42].map(s => ball(0.036, '#ff5a3c', x + s, Math.abs(s) > 0.2 ? 0.3 : 0.4, z + 0.04))); } // the arch
  t.block(-4.2, 0.18, 0.38, 0.32, 0.3, '#a3503a', { rows: 2, gap: 0.13, how: 0.8 }); t.block(-3.18, 0.18, 0.3, 0.28, 0.3, '#c9b48c', { rows: 2, gap: 0.13, how: 0.8 });
  ['#e0508c', '#3c6fc4', '#e8a32a', '#3aa678'].forEach((c, k) => t.shop(-4.26 + k * 0.33, -2.02, 0.32, 0.36 + (k % 2) * 0.07, ['#8c4432', '#d9c7a4', '#7d3a2b', '#b8a58a'][k], c));
  // The shopping centre on the left and the Co-op on the right hold the cards on their roofs.
  for (const [k, [x, z]] of ROOFS.entries()) { t.matt.push(box(1.36, ROOF_Y - 0.03, 0.86, k ? '#dfe5e8' : '#d8c49a', x, 0, z), box(1.4, 0.03, 0.9, k ? '#2f7fb8' : '#c9652c', x, ROOF_Y - 0.03, z)); t.lit.push(...Array.from({ length: 7 }, (_, n) => pane(n % 3 === 1 ? '#fff4cf' : WARM[n % 3], 0.15, 0.15, x - 0.57 + n * 0.19, 0.12, z + 0.434))); }
  // ---- The back: Heaton Park, the Northern Quarter, Castlefield, Salford Quays, Ancoats ----
  t.matt.push(...tree(-4.2, -4.18, 1.1, '#3f8a4c'), ...tree(-3.98, -3.92, 0.8, '#4b9455'), ...tree(-4.3, -3.86, 0.9, '#367c45'), ...tree(-3.88, -4.26, 0.75, '#4b9455'));
  t.block(-3.5, -4.12, 0.42, 0.44, 0.34, '#9a4632', { rows: 3, how: 0.7 }); t.block(-3.03, -4.12, 0.44, 0.36, 0.34, '#c7a777', { rows: 2, how: 0.7 }); t.block(-4.12, -3.18, 0.5, 0.46, 0.36, '#7d3a2b', { rows: 3, how: 0.7 }); t.block(-3.56, -3.18, 0.48, 0.56, 0.36, '#a5553c', { rows: 3, how: 0.6 }); t.block(-3.02, -3.18, 0.5, 0.42, 0.36, '#8c4432', { rows: 2, how: 0.7 });
  t.matt.push(...[0.12, 0.27, 0.42].flatMap((y, k) => [box(0.2, 0.012, 0.06, DARK, -3.56, y, -2.96), tint(new BoxGeometry(0.2, 0.012, 0.03), DARK, at(-3.56, y + 0.075, -2.95, 0, 0, k % 2 ? 0.62 : -0.62))])); [['#f4c02a', 0.19], ['#1f9aa8', 0.15], ['#e0508c', 0.11], [STONE, 0.07], [DARK, 0.03]].forEach(([c, r], k) => t.matt.push(tint(new CylinderGeometry(r as number, r as number, 0.01, 24), c as string, at(-3.02, 0.22, -2.992 + k * 0.004, Math.PI / 2)))); // fire escape, and a mural
  for (let k = 0; k < 9; k++) { const x = -2.38 + k * 0.32; t.matt.push(box(0.09, 0.3, 0.26, BRICK, x - 0.16, 0, -3.86), tint(new TorusGeometry(0.115, 0.035, 6, 14, Math.PI), '#b0604a', at(x, 0.18, -3.74))); } t.matt.push(box(2.96, 0.09, 0.28, '#96402c', -1.06, 0.29, -3.86), box(2.96, 0.05, 0.02, '#c9b48c', -1.06, 0.38, -3.73), box(2.96, 0.05, 0.02, '#c9b48c', -1.06, 0.38, -3.99)); // the viaduct
  { // the theatre on the water, all steel angles, and the studios
    const x = 1.28, z = -3.55; t.matt.push(box(0.94, 0.05, 0.62, '#c9c5b8', x, 0, z)); t.glass.push(rod(0.17, 0.42, '#cfd8dc', x - 0.2, 0.05, z - 0.06, 0.2, 24), tint(wedge([-0.3, 0, 0.42, 0, 0.42, 0.2, -0.02, 0.44], 0.34, 0.006), '#b7c4ca', at(x + 0.12, 0.05, z - 0.04)), tint(wedge([-0.55, 0, 0.5, 0.06, 0.5, 0.1, -0.55, 0.04], 0.2, 0.004), '#e2e8ea', at(x, 0.26, z + 0.2))); t.matt.push(box(0.05, 0.36, 0.05, '#e0702a', x + 0.4, 0.05, z + 0.2), rod(0.06, 0.52, '#7443a8', x - 0.38, 0.05, z - 0.1, 0.06, 6)); t.lit.push(pane('#ffb84a', 0.7, 0.13, x + 0.05, 0.14, z + 0.135), pane('#ffe7b0', 0.28, 0.08, x + 0.24, 0.32, z + 0.137));
    for (const [X, Z, w, h, c] of [[2.62, -4.1, 0.42, 0.42, '#7fa9b8'], [3.18, -4.1, 0.4, 0.5, '#5f8fa3'], [3.74, -4.1, 0.42, 0.4, '#8fb6c2']] as const) t.block(X, Z, w, h, 0.36, c, { glass: true, rows: 4, gap: 0.1, how: 0.55 });
      }
  { const x = 3.8, z = -2.42; t.block(x, z, 1.1, 0.46, 0.36, RED, { rows: 3, gap: 0.12, how: 0.8, roof: STONE }); t.matt.push(box(0.17, 0.58, 0.4, '#93402c', x - 0.42, 0, z), tint(new ConeGeometry(0.14, 0.13, 4).rotateY(Math.PI / 4), '#4f8f86', at(x - 0.42, 0.645, z)), rod(0.075, 0.95, '#a94c34', x + 0.36, 0, z - 0.06, 0.05, 14), rod(0.066, 0.04, STONE, x + 0.36, 0.9, z - 0.06, 0.066, 14)); } // Ancoats
  // ---- The right: West Didsbury, Didsbury, Chorlton and King Street ----
  t.shop(3.34, -1.62, 0.42, 0.38, '#a5553c', '#ffe7b0', '#2c6b5a'); t.shop(3.78, -1.62, 0.42, 0.42, '#efe6d2', '#fff0c8', '#e0702a'); t.shop(4.22, -1.62, 0.42, 0.38, '#a5553c', '#ffe7b0', '#3c6fc4');
  t.villa(3.42, 0.32, '#a5553c', '#5b4a45', '#2d5a7a'); t.villa(4.12, 0.32, '#efe6d2', '#6b4a3a', '#7a2d2d'); t.matt.push(...tree(3.77, 0.5, 0.9, '#3f8a4c'), ...tree(4.38, 0.72, 0.8, '#5aa35a'));
  { const x = 3.78, z = 1.02; t.matt.push(box(0.13, 0.5, 0.13, '#f1ece0', x, 0, z), box(0.18, 0.05, 0.18, '#d9d2c0', x, 0, z), box(0.17, 0.03, 0.17, '#d9d2c0', x, 0.5, z), tint(new ConeGeometry(0.11, 0.14, 4).rotateY(Math.PI / 4), '#5d7f78', at(x, 0.6, z))); t.lit.push(tint(new CylinderGeometry(0.048, 0.048, 0.006, 20), '#fff6d8', at(x, 0.42, z + 0.068, Math.PI / 2))); t.matt.push(box(0.008, 0.036, 0.004, DARK, x, 0.42, z + 0.073), box(0.026, 0.008, 0.004, DARK, x + 0.01, 0.416, z + 0.073)); } // the clock in the village
  t.villa(3.44, 2.0, '#b5654a', '#4a5157', '#e0a02a'); t.villa(4.12, 2.0, '#a5553c', '#4a5157', '#3aa678'); t.matt.push(...tree(3.78, 1.9, 0.75, '#4b9455'), ...tree(4.4, 2.6, 0.95, '#3f8a4c'), ...tree(3.2, 2.72, 0.8, '#5aa35a'), ...tree(3.2, 1.0, 0.7, '#4b9455'));
  { const x = 3.78, z = 3.8, s = '#e6dcc4'; t.matt.push(box(1.16, 0.44, 0.5, s, x, 0.05, z), box(1.24, 0.05, 0.66, '#cfc4a8', x, 0, z + 0.04), box(1.22, 0.06, 0.62, '#cfc4a8', x, 0.49, z + 0.03), tint(wedge([-0.4, 0, 0.4, 0, 0, 0.16], 0.12, 0.004), s, at(x, 0.55, z + 0.26)), ...Array.from({ length: 6 }, (_, k) => rod(0.034, 0.44, '#fbf6e8', x - 0.4 + k * 0.16, 0.05, z + 0.3, 0.03)), ball(0.05, '#eab93a', x, 0.76, z + 0.26), box(1.08, 0.012, 0.48, '#9fb0a8', x, 0.55, z - 0.03), ...[-0.4, 0.4].map(k => box(0.16, 0.05, 0.2, s, x + k, 0.55, z - 0.06)), rod(0.17, 0.05, s, x, 0.55, z - 0.06, 0.17, 24), tint(new SphereGeometry(0.15, 24, 10, 0, TAU, 0, Math.PI / 2), '#4f9a86', at(x, 0.6, z - 0.06)), ball(0.022, '#eab93a', x, 0.76, z - 0.06)); t.windows(x, z, 1.16, 0.5, 0.09, 0.36, 2, 0.16, 0.9); t.lit.push(pane('#ffd75a', 0.16, 0.07, x, 0.6, z + 0.327)); } // old money
  // ---- Town ----
  { // the Town Hall: gables, turrets and the clock tower
    const x = 0.34, z = -1.36, S = '#c9ad7c', D = '#a58a5e'; t.matt.push(box(1.3, 0.4, 0.5, S, x, 0, z), box(1.33, 0.025, 0.53, D, x, 0.4, z), tint(wedge([-0.27, 0, 0.27, 0, 0, 0.24], 1.24, 0.004), ROOF, at(x, 0.42, z, 0, Math.PI / 2))); t.windows(x, z, 1.3, 0.5, 0.05, 0.34, 2, 0.11, 0.85, 0.5);
    for (const s of [-0.56, 0.56]) t.matt.push(box(0.2, 0.52, 0.56, S, x + s, 0, z), tint(new ConeGeometry(0.16, 0.26, 4).rotateY(Math.PI / 4), ROOF, at(x + s, 0.65, z + 0.12))); t.matt.push(box(0.3, 0.92, 0.3, S, x, 0, z + 0.14), box(0.34, 0.04, 0.34, D, x, 0.62, z + 0.14), box(0.34, 0.04, 0.34, D, x, 0.9, z + 0.14), tint(new ConeGeometry(0.2, 0.44, 8), ROOF, at(x, 1.15, z + 0.14)), ball(0.028, '#eab93a', x, 1.39, z + 0.14), ...[-1, 1].flatMap(a => [-1, 1].map(b => tint(new ConeGeometry(0.035, 0.17, 6), D, at(x + a * 0.14, 1.02, z + 0.14 + b * 0.14)))), box(0.13, 0.22, 0.012, '#5a3a26', x, 0, z + 0.292));
    t.lit.push(tint(new CylinderGeometry(0.105, 0.105, 0.012, 28), '#fff3cc', at(x, 0.775, z + 0.295, Math.PI / 2)), ...[-0.07, 0.07].map(s => pane('#ffd98a', 0.05, 0.2, x + s, 0.45, z + 0.294))); t.matt.push(box(0.014, 0.08, 0.006, DARK, x, 0.775, z + 0.304), box(0.055, 0.014, 0.006, DARK, x + 0.022, 0.77, z + 0.304));
  }
  t.matt.push(...put(library(), 1.62, -1.32, 0, 1.55)); t.lit.push(...Array.from({ length: 9 }, (_, k) => { const a = (k - 4) * 0.36; return pane('#ffd98a', 0.09, 0.17, 1.62 + Math.sin(a) * 0.396, 0.24, -1.32 + Math.cos(a) * 0.396, a); }));
  t.matt.push(...put(hum(), -0.78, -1.5, 0, 1.62)); t.windows(-0.78 + 0.032, -1.5, 0.405, 0.211, 0.86, 0.7, 8, 0.07, 0.35, 0.5);
  for (const [x, z, h, c] of [[-1.42, -1.2, 1.28, '#5b8798'], [-1.86, -1.55, 1.62, '#4d7789'], [-2.3, -1.2, 1.08, '#6a97a6'], [-1.38, -1.86, 1.46, '#446c7d']] as const) { t.block(x, z, 0.32, h, 0.32, c, { glass: true, rows: Math.round(h / 0.095), gap: 0.08, how: 0.33, roof: '#dfe9ec' }); t.matt.push(...[-0.05, 0.05].map(s => box(0.014, h, 0.33, '#dfe9ec', x + s, 0, z)), box(0.12, 0.06, 0.12, STEEL, x, h + 0.03, z)); }
  t.block(1.42, -2.16, 0.34, 1.0, 0.26, '#2f3a42', { rows: 9, gap: 0.085, how: 0.5 }); t.block(0.84, -2.2, 0.5, 0.56, 0.34, '#b9b3a4', { rows: 4, how: 0.6 }); t.block(0.2, -2.2, 0.56, 0.72, 0.34, '#a5553c', { rows: 5, how: 0.6 }); t.block(-0.4, -2.22, 0.44, 0.5, 0.3, '#d5c9ae', { rows: 4, how: 0.6 }); t.block(2.0, -2.16, 0.46, 0.62, 0.34, '#93a7ae', { glass: true, rows: 5, how: 0.5 }); t.block(2.4, -1.3, 0.34, 0.46, 0.42, '#a5553c', { rows: 3, how: 0.7 });
  for (const [x, z] of [[-1.05, -0.92], [1.12, -0.92], [2.1, -0.92], [-2.5, -0.9], [-2.95, 3.6], [-0.42, 3.62], [1.02, 3.62]]) t.matt.push(...tree(x, z, 0.5, '#4b9455'));
}

interface Walker { a: [number, number]; b: [number, number]; speed: number; off: number; size: number }
/** People, and where they walk: along the pavements, never on the square where the dice land. */
function crowd(): Walker[] {
  const rnd = dice(19), res: Walker[] = [], line = (n: number, ax: number, az: number, bx: number, bz: number) => { for (let k = 0; k < n; k++) { const j = (rnd() - 0.5) * 0.09, flat = Math.abs(ax - bx) > Math.abs(az - bz); res.push({ a: [ax + (flat ? 0 : j), az + (flat ? j : 0)], b: [bx + (flat ? 0 : j), bz + (flat ? j : 0)], speed: 0.1 + rnd() * 0.1, off: rnd(), size: 0.85 + rnd() * 0.3 }); } };
  line(9, -2.9, 4.24, 0.9, 4.24); line(6, 1.7, 4.24, 3, 4.24); line(4, -1.45, 4.08, -0.45, 4.08); line(5, -4.4, 2.26, -3.25, 2.26); line(4, -4.35, 0.88, -3.25, 0.88); line(7, -4.4, -1.8, -3.05, -1.8); line(4, -4.4, -1.12, -3.1, -1.12); line(5, 3.25, -1.36, 4.4, -1.36); line(3, 3.3, 0.82, 4.4, 0.82); line(3, 3.3, 3.12, 4.4, 3.12);
  line(8, -2.4, -0.94, 2.5, -0.94); line(4, 1, -2.93, 4.3, -2.93); line(4, -4.35, -2.86, -2.5, -2.86); line(3, -3.24, 0.1, -3.24, 1.2); return res;
}

export interface City { place: Group; /** The streets and everything alive in them, without the ground. */ rest: Group; /** Lets the city live for a little while. */ alive(seconds: number): void }
/** Better models that a second look has for this city. */
export interface Models {
  town: Group; /** Soft dark round everything that stands on the ground. */ shade: CanvasImageSource;
  /** What drives and sails, looking along x, all in one material that takes colours. */ fleet: Partial<Record<Vehicle, BufferGeometry>>; paint: Material;
  /** The house that never sleeps: how high it jumps, and the colour of its windows. */ party(jump: number, color: Color): void;
}
export type Vehicle = 'tram' | 'car' | 'bus' | 'police' | 'train' | 'barge' | 'ferry';
export function city(w: Words, own?: Models): City {
  const place = new Group(), rest = new Group(), t = new Town(), rnd = dice(63); if (own) place.add(own.town); else buildings(t); street(t); place.add(rest);
  const add = <T extends Mesh>(m: T, shadow = false) => { m.castShadow = shadow; m.receiveShadow = shadow; rest.add(m); return m; };
  const floor = add(new Mesh(new PlaneGeometry(IN * 2, IN * 2).rotateX(-Math.PI / 2), new MeshStandardMaterial({ map: ground(w, own?.shade), roughness: 0.75 }))); floor.receiveShadow = true; place.add(floor);
  { const g: G[] = []; for (const x of [2.18, 2.62]) for (const z of [-2.98, -3.82]) g.push(rod(0.022, 0.5, '#eef2f3', x, 0, z), ball(0.03, '#c4312a', x, 0.51, z)); g.push(...[-2.98, -3.82].map(z => box(0.46, 0.022, 0.022, '#eef2f3', 2.4, 0.48, z))); t.matt.push(...g); }
  add(join(t.matt, { roughness: 0.75, metalness: 0 }), true); if (t.glass.length) add(join(t.glass, { roughness: 0.12, metalness: 0.35 }), true); add(new Mesh(join(t.lit).geometry, new MeshBasicMaterial({ vertexColors: true })));
  const map = ripples(), wet = new MeshPhysicalMaterial({ map, roughness: 0.14, clearcoat: 1, clearcoatRoughness: 0.08 }), pool = (x0: number, z0: number, x1: number, z1: number) => tint(new PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2), '#fff', at((x0 + x1) / 2, 0.012, (z0 + z1) / 2));
  { const m = join([pool(0.5, -IN, IN, -2.88), pool(-IN, -1.68, -3.04, -1.26), pool(-2.44, -3.62, 0.5, -3.2)]), g = m.geometry, p = g.attributes.position, uv = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { uv[2 * i] = p.getX(i) / 1.5; uv[2 * i + 1] = p.getZ(i) / 1.5; } g.setAttribute('uv', new BufferAttribute(uv, 2)); add(new Mesh(g, wet)).receiveShadow = true; }
  // Names on little street signs, all in one picture.
  const names: [string, number, number, number, number, number?][] = [[w.spaces[9], -2.2, 4.0, 0.86, 0, 0.67], [w.spaces[6], -0.92, 4.27, 0.74, 1, 0.2], [w.spaces[3], 1.36, 4.27, 0.58, 1, 0.2], [w.spaces[1], 2.36, 4.0, 0.8, 0, 0.67], [w.spaces[11], -3.68, 2.86, 0.84, 2, 0.67], [w.spaces[13], -3.73, 2.32, 0.74, 2, 0.24], [w.spaces[16], -3.7, 0.98, 0.76, 2], [w.spaces[19], -3.75, -1.1, 0.84, 2], ['Northern Quarter', -3.52, -2.74, 1.1, 3], [w.spaces[27], 2.55, -2.8, 0.98, 3], [w.spaces[31], 3.8, -1.18, 0.98, 4], [w.spaces[32], 3.78, 1.24, 0.72, 4], [w.spaces[34], 3.78, 2.4, 0.72, 4], [w.spaces[39], 3.78, 4.27, 0.86, 5, 0.2]];
  { const signs: BufferGeometry[] = [], colors = ['#3b4247', '#8c3d2b', '#6d2f7d', '#1f5f7a', '#2f6b42', '#8a6414'], sheet = canvas(1024, 96 * names.length, c => names.forEach(([n, , , wide, k], i) => { c.fillStyle = colors[k]; c.fillRect(0, i * 96, 1024, 96); c.save(); c.translate(512, i * 96 + 50); c.scale(1024 / ((wide / 0.17) * 96), 1); c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `800 66px ${TEXT}`; c.fillText(n, 0, 0, (wide / 0.17) * 96 - 24); c.restore(); }));
    names.forEach(([, x, z, wide, , y = 0.085], i) => { const g = new PlaneGeometry(wide, 0.17), uv = g.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setY(k, 1 - (i + 1 - uv.getY(k)) / names.length); g.rotateX(-0.85).translate(x, y, z); signs.push(g); }); add(new Mesh(mergeGeometries(signs)!, new MeshBasicMaterial({ map: sheet }))); }

  // ---- What moves ----
  const many = (g: BufferGeometry, m: Material, n: number) => { const x = new InstancedMesh(g, m, n); x.frustumCulled = false; return add(x); }, M = new Matrix4(), Q = new Quaternion(), P = new Vector3(), K = new Vector3(), UP = new Vector3(0, 1, 0), E = new Euler(), set = (m: InstancedMesh, i: number, x: number, y: number, z: number, ry = 0, s = 1, sy = s) => { M.compose(P.set(x, y, z), Q.setFromAxisAngle(UP, ry), K.set(s, sy, s)); m.setMatrixAt(i, M); };
  const model = (parts: G[], look = {}) => { const m = join(parts, { roughness: 0.45, ...look }); return [m.geometry, m.material as Material] as const; };
  // Everything that drives, sails, swings or waddles is one shape with a joint for each of them, so all of it is drawn at once.
  const kit: BufferGeometry[] = [], better: BufferGeometry[] = [], joints: Bone[] = [], fleet = (parts: G[], n = 1, paint?: string[], kind?: Vehicle) => {
    const from = joints.length, model = kind && own?.fleet[kind], one = model ? model.clone() : join(parts).geometry; if (model) one.setAttribute('color', new BufferAttribute(new Float32Array(one.attributes.position.count * 3).fill(1), 3)); for (let i = 0; i < n; i++) { const g = one.clone(), k = g.attributes.position.count, c = g.attributes.color, dye = paint && new Color(paint[i]); g.setAttribute('skinIndex', new BufferAttribute(new Uint16Array(k * 4).fill(from + i), 4)); g.setAttribute('skinWeight', new BufferAttribute(new Float32Array(k * 4).map((_, j) => +(j % 4 === 0)), 4)); if (dye) for (let j = 0; j < k; j++) c.setXYZ(j, c.getX(j) * dye.r, c.getY(j) * dye.g, c.getZ(j) * dye.b); (model ? better : kit).push(g); joints.push(new Bone()); } return from;
  }, put = (i: number, x: number, y: number, z: number, ry = 0, s = 1, rx = 0) => { joints[i].matrixWorld.compose(P.set(x, y, z), Q.setFromEuler(E.set(rx, ry, 0, 'YXZ')), K.set(s, s, s)); };
  const TRAMS = 3, CARS = 3, trams = fleet(([soft(0.4, 0.2, 0.17, 0.04, BEE, 0, 0.03), box(0.35, 0.08, 0.176, DARK, 0, 0.12), box(0.1, 0.03, 0.09, STEEL, 0, 0.23), box(0.08, 0.15, 0.178, '#d99b10', 0.02, 0.05)]), TRAMS * CARS, undefined, 'tram');
  const autos = fleet(([soft(0.26, 0.07, 0.13, 0.025, '#fff', 0, 0.025), soft(0.15, 0.065, 0.115, 0.025, '#4a5860', -0.01, 0.08), ...[-0.08, 0.08].flatMap(x => [-0.06, 0.06].map(z => wheel(0.03, 0.02, '#222', x, 0.03, z)))]), 9, [STONE, '#c4312a', '#2f6fc4', '#3b4247', '#8fa3ad', '#2c8a5a', '#e8882a', '#efe6d2', '#7d8a90'], 'car');
  const buses = fleet(([soft(0.42, 0.24, 0.15, 0.03, BEE, 0, 0.03), box(0.38, 0.055, 0.156, DARK, 0, 0.08), box(0.38, 0.055, 0.156, DARK, 0, 0.18), ...[-0.13, 0.13].flatMap(x => [-0.065, 0.065].map(z => wheel(0.036, 0.025, '#222', x, 0.036, z)))]), 3, undefined, 'bus');
  const police = fleet(([soft(0.32, 0.15, 0.15, 0.03, '#f4f6f6', 0, 0.03), ...[0, 1, 2, 3].flatMap(k => [0, 1].map(r => box(0.07, 0.035, 0.156, (k + r) % 2 ? '#23508f' : '#e6dc2c', -0.1 + k * 0.07, 0.06 + r * 0.035)))]), 1, undefined, 'police');
  const people = crowd(), kids = 8, bodies = many(...model([rod(0.026, 0.085, '#fff', 0, 0, 0, 0.034, 8)]), people.length + kids), heads = many(...model([ball(0.03, '#fff', 0, 0.112)]), people.length + kids + 1);
  { const coats = ['#c4312a', '#2f6fc4', '#f2b61b', '#2c8a5a', '#3b4247', '#e0508c', '#efe6d2', '#7443a8', '#e8882a', '#5f8fc4'], skins = ['#f2c9a5', '#c98f62', '#8a5a3a', '#5c3a26', '#e8b48a']; for (let i = 0; i < people.length + kids; i++) { bodies.setColorAt(i, new Color(i < people.length ? coats[Math.floor(rnd() * coats.length)] : i % 2 ? '#c4312a' : '#efe6d2')); heads.setColorAt(i, new Color(skins[Math.floor(rnd() * skins.length)])); } heads.setColorAt(people.length + kids, new Color('#fff')); } // the last one is the ball
  const train = fleet(([soft(0.46, 0.17, 0.17, 0.03, '#2f6f8f', 0, 0.02), box(0.4, 0.06, 0.176, '#ffe9b0', 0, 0.09), box(0.46, 0.03, 0.174, '#e8e4d8', 0, 0.045)]), 4, undefined, 'train');
  const barge = fleet(([soft(0.52, 0.07, 0.13, 0.03, '#2c5a3f', 0, 0), box(0.34, 0.06, 0.1, '#a3312a', -0.03, 0.06), box(0.36, 0.014, 0.115, CREAM, -0.03, 0.12), ...[-0.12, 0, 0.12].map(x => box(0.05, 0.03, 0.104, '#ffe39a', x - 0.03, 0.075)), rod(0.012, 0.06, DARK, 0.08, 0.13)]), 1, undefined, 'barge'), ferry = fleet(([soft(0.46, 0.08, 0.18, 0.04, STONE, 0, 0), box(0.3, 0.07, 0.14, '#5f9fb8', -0.03, 0.07), box(0.34, 0.014, 0.16, '#fff', -0.03, 0.14), box(0.46, 0.02, 0.184, '#c4312a', 0, 0.035)]), 1, undefined, 'ferry');
  const rowers = fleet(([soft(0.4, 0.03, 0.05, 0.012, '#f0c930', 0, 0), ...[-0.1, -0.02, 0.06, 0.14].flatMap((x, k) => [ball(0.022, '#c98f62', x, 0.075), rod(0.016, 0.04, '#2f6fc4', x, 0.02), tint(new BoxGeometry(0.012, 0.006, 0.26), STONE, at(x, 0.035, 0, 0, k % 2 ? 0.25 : -0.25))])]), 2), swans = fleet(([ball(0.05, '#fff', 0, 0.03, 0, 1.3, 0.75, 0.8), wire('#fff', 0.013, [0.05, 0.04, 0], [0.08, 0.09, 0], [0.07, 0.13, 0], [0.1, 0.14, 0]), ball(0.012, '#e8882a', 0.115, 0.135)]), 3), geese = fleet((PIECES[5](DARK)), 5);
  // The lift bridge over the Quays goes up for the ferry. Its posts stand still, with the buildings.
  const deck = fleet(([box(0.36, 0.025, 0.9, '#d9dee0', 2.4, 0, -3.4), ...[-1, 1].flatMap(s => [box(0.012, 0.012, 0.9, '#c4312a', 2.4 + s * 0.17, 0.09, -3.4), ...Array.from({ length: 7 }, (_, k) => rod(0.006, 0.08, STEEL, 2.4 + s * 0.17, 0.02, -3.82 + k * 0.14))])]));
  const CRANES = [[-1.86, -1.55, 1.68, 0.3], [0.2, -2.2, 0.76, -0.22]] as const, cranes = fleet(([rod(0.016, 0.34, '#e8882a', 0, 0, 0, 0.016, 6), box(0.72, 0.022, 0.022, '#e8882a', 0.2, 0.33), box(0.1, 0.06, 0.05, '#7d8a90', -0.12, 0.28), box(0.05, 0.05, 0.05, CREAM, 0.03, 0.27), rod(0.003, 0.2, DARK, 0.46, 0.14, 0, 0.003, 4), box(0.05, 0.04, 0.05, '#c4312a', 0.46, 0.11), wire('#e8882a', 0.005, [-0.14, 0.34, 0], [0.02, 0.44, 0], [0.5, 0.34, 0])]), 2);
  { const like = model([box(1, 1, 1, '#fff')])[1], bones = new Skeleton(joints, joints.map(() => new Matrix4())); for (const [g, look] of [[kit, like], [better, own?.paint]] as const) if (g.length) { const m = new SkinnedMesh(mergeGeometries(g)!, look); m.bindMode = 'detached'; m.bind(bones, new Matrix4()); m.frustumCulled = false; add(m); } }
  // Lights that change, all drawn at once: neon on the Curry Mile, the bars and their strings, the studios' screens, a red lamp on every tower, and the police.
  const LIT: { k: 'neon' | 'bar' | 'screen' | 'top' | 'police'; n: number; size: [number, number, number]; at: [number, number, number] }[] = [
    ...[[-4.17, 0.29], [-3.73, 0.34], [-3.29, 0.27]].map(([x, y], n) => ({ k: 'neon' as const, n, size: [0.36, 0.1, 0.02] as [number, number, number], at: [x, y + 0.05, 2.17] as [number, number, number] })),
    ...[0, 1, 2, 3].flatMap(n => [{ k: 'bar' as const, n, size: [0.26, 0.055, 0.02] as [number, number, number], at: [-4.26 + n * 0.33, 0.25, -1.84] as [number, number, number] }, { k: 'bar' as const, n, size: [0.014, 0.014, 0.42] as [number, number, number], at: [-4.26 + n * 0.33, 0.45, -1.62] as [number, number, number] }]),
    ...[2.62, 3.18, 3.74].map((x, n) => ({ k: 'screen' as const, n, size: [0.3, 0.17, 0.012] as [number, number, number], at: [x, 0.285, -3.912] as [number, number, number] })),
    ...[[-1.42, -1.2, 1.38], [-1.86, -1.55, 2.12], [-2.3, -1.2, 1.18], [-1.38, -1.86, 1.56], [1.42, -2.16, 1.07]].map(([x, z, y], n) => ({ k: 'top' as const, n, size: [0.04, 0.04, 0.04] as [number, number, number], at: [x, y, z] as [number, number, number] })), { k: 'police', n: 0, size: [0.05, 0.035, 0.12], at: [0, 0.2, 0] },
  ], lights = many(new BoxGeometry(1, 1, 1), new MeshBasicMaterial(), LIT.length), hue = new Color(); LIT.forEach((l, i) => { M.compose(P.set(...l.at), Q.identity(), K.set(...l.size)); lights.setMatrixAt(i, M); lights.setColorAt(i, hue.set('#fff')); });
  const party = own ? null : add(new Group() as unknown as Mesh); if (party) { const p = new Town(); p.terrace(0, 0, 3, '#96402c', ['#7443a8', '#2c8a5a', '#c4312a'], 0, 0.42); const a = join(p.matt, { roughness: 0.75, metalness: 0 }), b = new Mesh(join(p.lit).geometry, new MeshBasicMaterial({ vertexColors: true })); a.castShadow = a.receiveShadow = true; party.add(a, b); party.position.set(-3.68, 0, 2.78); } const beat = party ? ((party.children[1] as Mesh).material as MeshBasicMaterial).color : new Color();
  // Weather, of course: a cloud with rain under it crosses town, and the pigeons put up with it.
  const cloud = add(new Mesh(join([[-0.4, 0, 0.24], [-0.1, 0.08, 0.32], [0.26, 0.03, 0.27], [0.52, -0.03, 0.18], [0.05, -0.05, 0.27]].map(([x, y, r]) => ball(r, '#c3ccd1', x, y, 0, 1, 0.62, 0.8))).geometry, new MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.8, roughness: 1, depthWrite: false }))), drops = many(new CylinderGeometry(0.004, 0.004, 0.15, 4), new MeshBasicMaterial({ color: '#a9dcf2', transparent: true, opacity: 0.75 }), 60), falls = Array.from({ length: 60 }, () => [(rnd() - 0.5) * 1.1, rnd(), (rnd() - 0.5) * 0.45]);
  const birds = many(new ConeGeometry(0.03, 0.09, 3).rotateZ(-Math.PI / 2).scale(1, 0.4, 2.1), new MeshStandardMaterial({ color: '#59636b' }), 11), smoke = many(new SphereGeometry(0.05, 8, 6), new MeshBasicMaterial({ color: '#dfe3e4', transparent: true, opacity: 0.4, depthWrite: false }), 24), STACKS: [number, number, number, number][] = [[4.16, 0.98, -2.48, 1], [-3.73, 0.55, 1.98, 0.8], [-2.07, 0.6, 3.92, 0.7], [1.95, 0.12, 4.17, 0.8]];
  const moving = [bodies, heads, drops, birds, smoke, lights];

  let now = 0;
  const alive = (seconds: number) => {
    now += seconds; const T = now; map.offset.set(T * 0.018, Math.sin(T * 0.35) * 0.03);
    for (let k = 0; k < TRAMS; k++) for (let c = 0; c < CARS; c++) { const s = (k / TRAMS) * RAILS.len + T * 0.42 - c * 0.415, [x, z, a] = RAILS.at(s); put(trams + k * CARS + c, x, 0.005, z, a); }
    for (let k = 0; k < 9; k++) { const [x, z, a] = STREET.at(-(T * 0.5 + (k / 9) * STREET.len) + Math.sin(k * 5) * 0.2); put(autos + k, x, 0.005, z, a + Math.PI); }
    for (let k = 0; k < 2; k++) { const [x, z, a] = STREET.at(-(T * 0.5 + (0.055 + k / 2) * STREET.len)); put(buses + k, x, 0.005, z, a + Math.PI); } { const go = (T * 0.4) % 8.4; put(buses + 2, -4.3 + go * 0.88, 0.005, -2.62, 0, clamp(go * 2) * clamp((8.4 - go) * 2)); }
    { const s = -(T * 0.5 + 0.28 * STREET.len), [x, z, a] = STREET.at(s); put(police, x, 0.005, z, a + Math.PI); M.compose(P.set(x, 0.2, z), Q.setFromAxisAngle(UP, a), K.set(0.05, 0.035, 0.12)); lights.setMatrixAt(LIT.length - 1, M); }
    people.forEach((p, i) => { const long = Math.hypot(p.b[0] - p.a[0], p.b[1] - p.a[1]), s = ((T * p.speed) / long + p.off * 2) % 2, u = s < 1 ? s : 2 - s, x = p.a[0] + (p.b[0] - p.a[0]) * u, z = p.a[1] + (p.b[1] - p.a[1]) * u, y = Math.abs(Math.sin(T * 7 + i * 1.7)) * 0.012; set(bodies, i, x, y, z, 0, p.size); set(heads, i, x, y, z, 0, p.size); });
    { const bx = 0.29 + Math.sin(T * 0.9) * 0.36 + Math.sin(T * 2.3) * 0.08, bz = 3.86 + Math.sin(T * 1.3 + 1) * 0.17; set(heads, people.length + kids, bx, -0.085 + Math.abs(Math.sin(T * 3.1)) * 0.07, bz, 0, 0.95); for (let k = 0; k < kids; k++) { const hx = 0.29 + ((k % 4) - 1.5) * 0.25, hz = 3.74 + (k > 3 ? 0.24 : 0), pull = k % 4 === 1 ? 0.62 : 0.34, x = hx + (bx - hx) * pull + Math.sin(T * 1.7 + k * 2) * 0.05, z = hz + (bz - hz) * pull, y = Math.abs(Math.sin(T * 9 + k)) * 0.022; set(bodies, people.length + k, x, y, z, 0, 0.82); set(heads, people.length + k, x, y, z, 0, 0.82); } }
    { const go = (T * 0.75) % 11; for (let k = 0; k < 4; k++) { const x = -3 + go - k * 0.475, s = clamp((x + 2.45) * 6) * clamp((0.36 - x) * 6); put(train + k, x, 0.39, -3.86, 0, Math.max(0.0001, s)); } }
    const trip = (T * 0.055) % 2, over = trip < 1 ? trip : 2 - trip, fx = 0.95 + ease(over) * 3.1; put(ferry, fx, 0.02 + Math.sin(T * 1.6) * 0.006, -3.12, trip < 1 ? 0 : Math.PI, 1, Math.sin(T * 1.3) * 0.03); const up = ease(clamp(1.5 - Math.abs(fx - 2.4) * 1.7)); put(deck, 0, 0.07 + up * 0.36, 0);
    { const s = (T * 0.07) % 2, u = s < 1 ? s : 2 - s; put(barge, -4.2 + u * 0.9, 0.02, -1.47, s < 1 ? 0 : Math.PI); } for (let k = 0; k < 2; k++) { const s = (T * 0.09 + k * 0.9) % 2, u = s < 1 ? s : 2 - s; put(rowers + k, 2.85 + u * 1.3 + Math.sin(T * 4 + k) * 0.015, 0.02, -3.52 - k * 0.17, s < 1 ? 0 : Math.PI); }
    for (let k = 0; k < 3; k++) { const a = T * 0.16 + k * 0.5; put(swans + k, 0.72 + Math.cos(a) * 0.13 + k * 0.04, 0.014, -3.85 + Math.sin(a) * 0.34, -a - Math.PI / 2, 0.95); } for (let k = 0; k < 5; k++) { const a = T * 0.2 - k * 0.42; put(geese + k, 3.85 + Math.cos(a) * 0.46, 0.005 + Math.abs(Math.sin(T * 6 + k)) * 0.008, 2.72 + Math.sin(a) * 0.27, -a - Math.PI / 2, k ? 0.1 : 0.16); }
    CRANES.forEach(([x, z, y, pace], k) => put(cranes + k, x, y, z, Math.sin(T * pace) * 1.5 + pace * 3));
    LIT.forEach(({ k, n }, i) => lights.setColorAt(i, k === 'neon' ? hue.set(LAMPS[(n + Math.floor(T * 0.8)) % 6]).multiplyScalar(0.85 + 0.25 * Math.sin(T * 5 + n * 2)) : k === 'bar' ? hue.set(RAINBOW[(n + Math.floor(T * 1.6)) % 6]) : k === 'screen' ? hue.setHSL((T * 0.05 + n * 0.27) % 1, 0.75, 0.55) : k === 'top' ? hue.set('#ff3b30').multiplyScalar(0.45 + 0.7 * Math.max(0, Math.sin(T * 2.2 + n * 0.4))) : hue.set('#3d8bff').multiplyScalar(Math.sin(T * 14) > 0 ? 1.4 : 0.35))); lights.instanceColor!.needsUpdate = true;
    { const b = Math.max(0, Math.sin(T * TAU * 1.9)) ** 3; beat.setHSL((Math.floor(T * 1.9) * 0.29) % 1, 0.85, 0.62); party?.scale.set(1 + b * 0.012, 1 + b * 0.05, 1); own?.party(b, beat); }
    { const go = (T * 0.2) % 9, x = -3.4 + go, y = 1.7, here = clamp(go * 1.6) * clamp((6.4 - go) * 1.6); cloud.position.set(x, y, -2.1); cloud.scale.setScalar(Math.max(0.0001, here)); falls.forEach(([dx, off, dz], i) => { const f = (T * 1.5 + off) % 1; set(drops, i, x + dx - f * 0.08, y - 0.12 - f * 1.25, -2.1 + dz, 0, here > 0.6 ? 1 : 0.0001); }); }
    for (let k = 0; k < 11; k++) { const a = T * 0.45 + k * 0.21, r = 1.5 + Math.sin(k * 3) * 0.16; set(birds, k, Math.cos(a) * r * 1.5 - 0.1, 1.45 + Math.sin(T * 0.7 + k) * 0.1, -1.2 + Math.sin(a) * r * 0.6, -a - Math.PI / 2, 0.75, 0.5 + Math.abs(Math.sin(T * 9 + k)) * 1.6); }
    for (let k = 0; k < 24; k++) { const [x, y, z, s] = STACKS[k % 4], f = (T * 0.28 + Math.floor(k / 4) / 6) % 1; set(smoke, k, x + f * 0.2 + Math.sin(T + k) * 0.015, y + f * 0.42, z, 0, Math.max(0.0001, s * (0.35 + f * 1.3) * (1 - f) * 1.6)); }
    for (const m of moving) m.instanceMatrix.needsUpdate = true;
  };
  alive(6); return { place, rest, alive };
}
