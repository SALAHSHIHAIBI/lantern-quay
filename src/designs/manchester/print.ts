// The printed board: where each space is, what is written on it, and the pictures for the flat view.
import type { Place, Words } from '../../client/contract.ts';
import { BOARD, GO_PAY } from '../../engine/board.ts';

export const CORNER = 1.6, SIDE = 9 + 2 * CORNER, HALF = SIDE / 2, TOP = 0.16, BAR = 0.36, INK = '#1c2024', STONE = '#f1efe8', SLATE = '#2c353c', BEE = '#f2b61b', BRICK = '#8f3a2b', WATER = '#5b8ba6', TITLE = 'Josefin, sans-serif', TEXT = 'Figtree, sans-serif';
export type C = CanvasRenderingContext2D;
/** Always the same "random" numbers, so that everybody's board looks alike. */
export const dice = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
/** Turns a point given for the bottom side (x along it, z outward) to the side a space is on. */
export function place(i: number, x: number, z: number, w: number, d: number, y = TOP): Place {
  const k = i % 10, along = k ? HALF - CORNER - (k - 0.5) + x : HALF - CORNER / 2 + x, out = HALF - CORNER / 2 + z, q = Math.floor(i / 10);
  const [px, pz] = [[along, out], [-out, along], [-along, -out], [out, -along]][q];
  return { x: px, y, z: pz, w, d, turn: (-q * Math.PI) / 2 };
}
export const mark = (c: C, s: string, x: number, y: number, size: number, max: number, weight = 700) => { c.font = `${weight} ${size}px ${TITLE}`; const w = c.measureText(s).width; if (w > max) c.font = `${weight} ${(size * max) / w}px ${TITLE}`; c.fillText(s, x, y); };
const dot = (c: C, x: number, y: number, r: number) => { c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); };
const poly = (c: C, pts: number[]) => { c.beginPath(); for (let i = 0; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]); c.closePath(); c.fill(); };
export const hexagon = (c: C, x: number, y: number, r: number) => { c.beginPath(); for (let k = 0; k < 6; k++) c.lineTo(x + Math.sin((k * Math.PI) / 3) * r, y + Math.cos((k * Math.PI) / 3) * r); c.closePath(); };
/** A worker bee seen from above, `r` tall from its middle. */
export function bee(c: C, x: number, y: number, r: number, body: string, dark: string, wing: string) {
  c.save(); c.translate(x, y); c.scale(r, r); c.fillStyle = wing;
  for (const s of [-1, 1]) { c.save(); c.scale(s, 1); c.rotate(-0.42); c.beginPath(); c.ellipse(0.62, 0.02, 0.56, 0.2, 0, 0, 7); c.fill(); c.rotate(0.75); c.beginPath(); c.ellipse(0.46, -0.02, 0.4, 0.15, 0, 0, 7); c.fill(); c.restore(); }
  c.fillStyle = dark; dot(c, 0, -0.62, 0.2); c.strokeStyle = dark; c.lineWidth = 0.05; for (const s of [-1, 1]) { c.beginPath(); c.moveTo(s * 0.08, -0.76); c.quadraticCurveTo(s * 0.14, -0.96, s * 0.3, -1); c.stroke(); }
  c.fillStyle = body; c.beginPath(); c.ellipse(0, -0.28, 0.27, 0.25, 0, 0, 7); c.fill();
  c.save(); c.beginPath(); c.moveTo(-0.3, 0.05); c.quadraticCurveTo(-0.36, 0.6, 0, 1); c.quadraticCurveTo(0.36, 0.6, 0.3, 0.05); c.quadraticCurveTo(0, -0.2, -0.3, 0.05); c.clip(); c.fillRect(-1, -1, 2, 3); c.fillStyle = dark; for (const b of [0.1, 0.38, 0.66]) c.fillRect(-1, b, 2, 0.14); c.restore(); c.restore();
}

// ---- What goes where on a space ----
// The words are upright on every side and nothing stands on them: buildings have the inner edge, and pieces a strip of their own.
const side = (i: number) => Math.floor(i / 10);
export const wordsAt = (i: number) => (side(i) === 0 ? place(i, 0, 0.42, 0.94, 0.74) : side(i) === 2 ? place(i, 0, -0.06, 0.94, 0.7) : place(i, 0, BOARD[i].kind === 'street' ? -0.01 : 0.09, 0.82, BOARD[i].kind === 'street' ? 0.92 : 0.86));
export function standAt(i: number, jail: boolean): Place {
  const q = side(i), turn = (-q * Math.PI) / 2, c = place(i, 0, 0, 0, 0); if (i % 10) return place(i, 0, q ? 0.6 : -0.18, 0.94, 0.4);
  if (i === 10) return jail ? { x: c.x + 0.22, y: TOP, z: c.z - 0.36, w: 0.7, d: 0.9, turn } : { x: c.x - 0.56, y: TOP, z: c.z - 0.2, w: 1.1, d: 0.4, turn };
  return { x: c.x, y: TOP, z: c.z - 0.34, w: q % 2 ? 0.75 : 1.4, d: q % 2 ? 1.4 : 0.75, turn };
}
/** Card for each side: brick dust, neon dusk, canal light, garden green. All pale, so that ink reads on every one. */
const CARD = ['#f7efe6', '#f4eef6', '#eaf2f6', '#eef5ea'];
/** What a street is like, drawn 0.44 wide in the colour of its set, standing on 0. */
const MOTIFS: ((c: C) => void)[] = [
  c => { for (const x of [-0.21, -0.07, 0.07]) { c.fillRect(x, -0.17, 0.13, 0.17); poly(c, [x - 0.01, -0.17, x + 0.065, -0.25, x + 0.14, -0.17]); c.fillRect(x + 0.09, -0.29, 0.025, 0.08); } }, // terraces
  c => { for (const x of [-0.21, 0.02]) { poly(c, [x, -0.16, x + 0.03, -0.27, x + 0.16, -0.27, x + 0.19, -0.16]); c.fillRect(x + 0.01, -0.16, 0.015, 0.16); c.fillRect(x + 0.165, -0.16, 0.015, 0.16); c.fillRect(x + 0.01, -0.08, 0.17, 0.08); } }, // stalls
  c => { c.beginPath(); c.roundRect(-0.21, -0.28, 0.42, 0.24, 0.04); c.fill(); dot(c, -0.11, -0.03, 0.035); dot(c, 0.11, -0.03, 0.035); c.fillStyle = '#f3ecf5'; c.fillRect(-0.18, -0.24, 0.36, 0.07); c.fillRect(-0.18, -0.14, 0.27, 0.05); }, // the bus
  c => { for (const [x, y] of [[-0.14, -0.2], [0, -0.16], [0.14, -0.2]]) { dot(c, x, y, 0.05); c.fillRect(x - 0.006, y - 0.12, 0.012, 0.08); c.fillRect(x - 0.012, y + 0.045, 0.024, 0.05); } c.fillRect(-0.21, -0.03, 0.42, 0.03); }, // lanterns
  c => { c.fillRect(-0.21, -0.24, 0.19, 0.24); c.fillRect(0.01, -0.31, 0.2, 0.31); }, // warehouses
  c => { c.fillRect(-0.21, -0.2, 0.3, 0.2); c.fillRect(0.12, -0.34, 0.045, 0.34); c.fillRect(-0.21, -0.23, 0.08, 0.05); }, // mills
  c => { dot(c, -0.13, -0.19, 0.085); c.fillRect(-0.142, -0.12, 0.024, 0.12); c.fillRect(0, -0.15, 0.2, 0.15); poly(c, [-0.02, -0.15, 0.1, -0.27, 0.22, -0.15]); }, // villas and trees
  c => { poly(c, [-0.2, -0.24, 0, -0.34, 0.2, -0.24]); for (let k = 0; k < 5; k++) c.fillRect(-0.18 + k * 0.08, -0.22, 0.04, 0.19); c.fillRect(-0.2, -0.03, 0.4, 0.03); }, // banks
];

/** `solid` leaves out the middle, which the solid table builds itself. */
export function print(c: C, S: number, w: Words, solid = false) {
  const u = S / SIDE, m = HALF - CORNER; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.fillStyle = SLATE; c.fillRect(0, 0, S, S);
  /** The largest size up to `size` at which the words fit, broken into lines on spaces. */
  const text: Fit = (s, x, y, size, weight = 800, wide = 0.92, high = 9) => {
    const lines: string[] = [], K = 100; for (; size > 0.05; size -= 0.004) { // measured a hundred times larger, since browsers round the widths of tiny letters
      lines.length = 0; c.font = `${weight} ${size * K}px ${TEXT}`; for (const word of s.split(' ')) { const l = lines.at(-1); if (l !== undefined && c.measureText(l + ' ' + word).width <= wide * K) lines[lines.length - 1] = l + ' ' + word; else lines.push(word); }
      if (lines.length * size <= high && lines.every(l => c.measureText(l).width <= wide * K)) break;
    } c.save(); c.translate(x, y); c.scale(1 / K, 1 / K); c.strokeStyle = c.fillStyle; c.lineWidth = 1.3; lines.forEach((l, k) => { const at = (k - (lines.length - 1) / 2) * size * K; c.strokeText(l, 0, at); c.fillText(l, 0, at); }); c.restore();
  };
  BOARD.forEach((b, i) => {
    const k = i % 10, q = side(i), W = k ? 1 : CORNER; c.save(); c.translate(S / 2, S / 2); c.rotate((q * Math.PI) / 2); c.scale(u, u); c.translate(k ? HALF - CORNER - k : HALF - CORNER, HALF - CORNER);
    c.fillStyle = k ? CARD[q] : STONE; c.fillRect(0, 0, W, CORNER); c.strokeStyle = INK; c.lineWidth = 0.022; if (b.kind === 'street') { c.fillStyle = w.groups[b.group].color; c.fillRect(0, 0, 1, BAR); c.strokeRect(0, 0, 1, BAR); } c.strokeRect(0, 0, W, CORNER); c.restore();
    // From here on everything is upright.
    c.save(); c.translate(S / 2, S / 2); c.scale(u, u); const o = place(i, 0, 0, 0, 0); if (!k) { c.translate(o.x - CORNER / 2, o.z - CORNER / 2); corner(c, b.kind, w, i, text); c.restore(); return; }
    if (b.kind === 'street') { const s = standAt(i, false); c.fillStyle = w.groups[b.group].color; c.globalAlpha = 0.55; for (const n of [-1, 1]) { c.save(); c.translate(s.x + (q === 1 ? -0.02 : q === 3 ? 0.02 : n * 0.23), s.z + (q % 2 ? n * 0.23 : 0) + (q % 2 ? 0.13 : 0.17)); c.scale(q % 2 ? 0.74 : 0.9, q % 2 ? 0.74 : 0.9); MOTIFS[b.group](c); c.restore(); } }
    c.globalAlpha = 1; const t = wordsAt(i), low = b.kind === 'tax' ? `Pay\u00a0${w.money(b.amount)}` : 'price' in b ? w.money(b.price) : ''; c.fillStyle = INK;
    text(w.spaces[i], t.x, t.z - (low ? 0.12 : 0), 0.26, 800, t.w, t.d - (low ? 0.24 : 0)); if (low) text(low, t.x, t.z + t.d / 2 - 0.11, 0.23, 900, t.w);
    if (b.kind !== 'street') { const p = place(i, 0, -0.58, 0, 0), z = q % 2 ? 0.5 : 0.56; c.translate(p.x, p.z); c.scale(z, z); icon(c, b.kind === 'tax' ? `tax${i}` : b.kind === 'utility' ? (i === 12 ? 'hum' : 'rain') : b.kind === 'card' ? `card${b.deck}` : b.kind, b.kind === 'card' ? w.decks[b.deck].color : ''); }
    c.restore();
  });
  if (solid) return;
  c.save(); c.translate(S / 2, S / 2); c.scale(u, u); skyline(c, m); c.strokeStyle = INK; c.lineWidth = 0.03; c.strokeRect(-m, -m, 2 * m, 2 * m);
  c.fillStyle = BRICK; c.beginPath(); c.roundRect(-3.75, -3.5, 7.5, 1.5, 0.12); c.fill(); c.strokeStyle = STONE; c.lineWidth = 0.035; c.beginPath(); c.roundRect(-3.65, -3.4, 7.3, 1.3, 0.08); c.stroke();
  c.fillStyle = STONE; mark(c, w.title.toUpperCase(), 0, -2.88, 0.86, 6.7); c.fillStyle = BEE; c.letterSpacing = '0.22px'; mark(c, 'MANCHESTER', 0.11, -2.3, 0.26, 6); c.letterSpacing = '0px';
  for (const [d, x] of [[0, -3.1], [1, 3.1]] as const) { c.save(); c.translate(x, 2.9); c.strokeStyle = w.decks[d].color; c.lineWidth = 0.035; c.setLineDash([0.12, 0.08]); c.strokeRect(-0.95, -0.62, 1.9, 1.24); c.restore(); }
  c.restore();
}
function icon(c: C, kind: string, color: string) {
  c.fillStyle = INK;
  if (kind === 'station') { c.fillStyle = BEE; c.beginPath(); c.roundRect(-0.38, -0.16, 0.76, 0.32, 0.08); c.fill(); c.fillStyle = INK; c.fillRect(-0.34, -0.1, 0.68, 0.13); c.fillStyle = BEE; for (const x of [-0.13, 0.09]) c.fillRect(x, -0.1, 0.04, 0.13); c.strokeStyle = INK; c.lineWidth = 0.025; c.beginPath(); c.moveTo(-0.08, -0.16); c.lineTo(0, -0.27); c.lineTo(0.08, -0.16); c.moveTo(-0.42, -0.28); c.lineTo(0.42, -0.28); c.moveTo(-0.42, 0.21); c.lineTo(0.42, 0.21); c.stroke(); }
  else if (kind === 'hum') { c.fillStyle = '#46606e'; c.fillRect(-0.09, -0.05, 0.18, 0.37); c.fillRect(-0.09, -0.32, 0.24, 0.29); c.fillRect(0.02, -0.42, 0.03, 0.12); c.strokeStyle = '#d29a10'; c.lineWidth = 0.03; for (const r of [0.14, 0.24]) for (const s of [0, Math.PI]) { c.beginPath(); c.arc(0.03, -0.38, r, s - 0.7, s + 0.7); c.stroke(); } }
  else if (kind === 'rain') { c.fillStyle = '#74858f'; dot(c, -0.17, -0.08, 0.14); dot(c, 0.02, -0.16, 0.19); dot(c, 0.2, -0.07, 0.13); c.fillRect(-0.17, -0.07, 0.37, 0.13); c.strokeStyle = WATER; c.lineWidth = 0.035; c.lineCap = 'round'; for (const [x, y] of [[-0.18, 0.14], [-0.04, 0.2], [0.1, 0.13], [0.23, 0.21]]) { c.beginPath(); c.moveTo(x, y); c.lineTo(x - 0.05, y + 0.11); c.stroke(); } }
  else if (kind === 'tax4') { c.fillStyle = '#a08a62'; c.fillRect(-0.13, -0.12, 0.26, 0.44); c.fillRect(-0.34, 0.08, 0.68, 0.24); poly(c, [-0.14, -0.12, 0, -0.44, 0.14, -0.12]); c.fillStyle = STONE; dot(c, 0, -0.02, 0.075); }
  else if (kind === 'tax38') { c.fillStyle = '#e0662a'; poly(c, [-0.06, -0.3, 0.06, -0.3, 0.2, 0.24, -0.2, 0.24]); c.fillRect(-0.28, 0.22, 0.56, 0.07); c.fillStyle = '#fff'; poly(c, [-0.095, -0.12, 0.095, -0.12, 0.13, 0.03, -0.13, 0.03]); }
  else if (kind === 'card0') { c.fillStyle = color; c.beginPath(); c.roundRect(-0.34, -0.28, 0.68, 0.42, 0.1); c.fill(); poly(c, [-0.18, 0.1, 0.02, 0.1, -0.2, 0.32]); c.fillStyle = '#fff'; for (const x of [-0.16, 0, 0.16]) dot(c, x, -0.07, 0.045); }
  else if (kind === 'card1') { c.fillStyle = color; c.beginPath(); c.roundRect(-0.32, -0.12, 0.64, 0.38, 0.06); c.fill(); c.fillStyle = BEE; c.beginPath(); c.roundRect(-0.35, -0.2, 0.7, 0.13, 0.04); c.fill(); for (const x of [-0.16, 0.02, 0.18]) dot(c, x, -0.27, 0.07); }
}
type Fit = (s: string, x: number, y: number, size: number, weight?: number, wide?: number, high?: number) => void;
/** Upright, with room for pieces above the words. */
function corner(c: C, kind: string, w: Words, i: number, text: Fit) {
  const m = CORNER / 2, name = w.spaces[i].toUpperCase();
  if (kind === 'jail') { // the yard is brick, with a barred window for whoever is inside
    c.fillStyle = BRICK; c.fillRect(0.45, 0, 1.15, 1.15); c.strokeStyle = '#74291c'; c.lineWidth = 0.01; for (let r = 0; r < 12; r++) { const y = r * 0.096; c.beginPath(); c.moveTo(0.45, y); c.lineTo(1.6, y); c.stroke(); for (let x = 0.45 + (r % 2) * 0.1; x < 1.6; x += 0.2) { c.beginPath(); c.moveTo(x, y); c.lineTo(x, Math.min(1.15, y + 0.096)); c.stroke(); } }
    c.fillStyle = '#d9d6cc'; c.fillRect(0.6, 0.1, 0.85, 0.72); c.strokeStyle = INK; c.lineWidth = 0.022; c.strokeRect(0.45, 0, 1.15, 1.15); c.strokeRect(0.6, 0.1, 0.85, 0.72); c.lineWidth = 0.035; for (let k = 1; k < 6; k++) { c.beginPath(); c.moveTo(0.6 + k * 0.142, 0.1); c.lineTo(0.6 + k * 0.142, 0.82); c.stroke(); }
    c.fillStyle = '#5a1f15'; c.fillRect(0.461, 0.86, 1.128, 0.279); c.fillStyle = '#fff'; text(name, 1.025, 1.005, 0.2, 800, 1.06); c.fillStyle = INK; text('JUST VISITING', m, 1.39, 0.2, 800, 1.45);
  } else if (kind === 'go') { c.fillStyle = BRICK; poly(c, [0.12, 0.42, 0.5, 0.16, 0.5, 0.32, 1.44, 0.32, 1.44, 0.52, 0.5, 0.52, 0.5, 0.68]); text(name, m, 1.04, 0.52, 900, 1.42); c.fillStyle = INK; text(`Collect ${w.money(GO_PAY)}`, m, 1.41, 0.2, 800, 1.45); }
  else if (kind === 'parking') { c.fillStyle = '#5fa3bd'; c.beginPath(); c.ellipse(m, 0.72, 0.58, 0.09, 0, 0, 7); c.fill(); for (const [x, r, g] of [[0.42, 0.24, '#3f8a4c'], [0.82, 0.29, '#367c45'], [1.2, 0.22, '#4b9455']] as const) { c.fillStyle = '#6b4a2c'; c.fillRect(x - 0.03, 0.4, 0.06, 0.28); c.fillStyle = g; dot(c, x, 0.36, r); } c.fillStyle = INK; text(name, m, 1.18, 0.29, 900, 1.45, 0.66); }
  else { c.fillStyle = '#f4f6f6'; c.strokeStyle = INK; c.lineWidth = 0.02; c.beginPath(); c.roundRect(0.24, 0.24, 1.12, 0.44, 0.1); c.fill(); c.stroke(); for (let k = 0; k < 8; k++) for (const r of [0, 1]) { c.fillStyle = (k + r) % 2 ? '#23508f' : '#e6dc2c'; c.fillRect(0.28 + k * 0.13, 0.42 + r * 0.09, 0.13, 0.09); } c.fillStyle = '#2f7dff'; c.fillRect(0.66, 0.13, 0.28, 0.11); c.fillStyle = INK; dot(c, 0.5, 0.7, 0.1); dot(c, 1.1, 0.7, 0.1); text(name, m, 1.1, 0.38, 900, 1.45); text(`Go to ${w.spaces[10]}`, m, 1.41, 0.18, 800, 1.45); }
}
/** Town from the south on a wet evening: mills behind, then the towers everybody argues about. */
function skyline(c: C, m: number) {
  const rnd = dice(23), y0 = m; c.save(); c.beginPath(); c.rect(-m, -m, 2 * m, 2 * m); c.clip();
  const sky = c.createLinearGradient(0, -m, 0, m); sky.addColorStop(0, '#5f717c'); sky.addColorStop(0.6, '#a3adb0'); sky.addColorStop(1, '#e2b98a'); c.fillStyle = sky; c.fillRect(-m, -m, 2 * m, 2 * m);
  const lights = (x: number, y: number, w: number, h: number, how: number, gx = 0.12, gy = 0.17) => { c.fillStyle = '#ffdc8a'; for (let a = y + 0.1; a < y0 - 0.1 && a < y + h; a += gy) for (let b = x + 0.05; b < x + w - 0.06; b += gx) if (rnd() < how) { c.globalAlpha = 0.45 + rnd() * 0.5; c.fillRect(b, a, 0.055, 0.08); } c.globalAlpha = 1; };
  for (let x = -m - 0.2; x < m;) { const w = 0.6 + rnd() * 0.7, h = 0.9 + rnd() * 0.7; c.fillStyle = '#8b7f7c'; c.fillRect(x, y0 - h, w, h); if (rnd() < 0.55) c.fillRect(x + w * 0.7, y0 - h - 0.9, 0.11, 0.9); x += w + rnd() * 0.12; }
  const box = (x: number, w: number, h: number, color: string, how = 0.4) => { c.fillStyle = color; c.fillRect(x, y0 - h, w, h); lights(x, y0 - h, w, h, how); };
  box(-3.5, 0.42, 3.1, '#4c6472'); box(-3.02, 0.4, 2.55, '#56707f'); box(-2.55, 0.42, 2.25, '#4c6472'); box(-3.95, 0.4, 2.0, '#56707f');
  box(-1.62, 0.42, 1.55, '#3d525f'); box(-1.62, 0.54, 2.95, '#3d525f', 0); lights(-1.6, y0 - 2.95, 0.54, 1.3, 0.45); c.fillStyle = STONE; c.fillRect(-1.66, y0 - 1.6, 0.62, 0.05); c.fillStyle = '#3d525f'; c.fillRect(-1.4, y0 - 3.3, 0.05, 0.36);
  c.fillStyle = '#6f6250'; c.fillRect(0.1, y0 - 1.0, 1.7, 1.0); c.fillRect(0.75, y0 - 1.95, 0.4, 1.95); poly(c, [0.72, y0 - 1.95, 0.95, y0 - 2.65, 1.18, y0 - 1.95]); for (const x of [0.1, 1.6]) poly(c, [x - 0.03, y0 - 1, x + 0.1, y0 - 1.35, x + 0.23, y0 - 1]); c.fillStyle = '#ffe9b4'; dot(c, 0.95, y0 - 1.72, 0.12); lights(0.15, y0 - 0.9, 1.6, 0.8, 0.6, 0.16, 0.2);
  c.fillStyle = '#d8d3c5'; c.fillRect(-0.95, y0 - 0.75, 0.95, 0.75); c.beginPath(); c.ellipse(-0.475, y0 - 0.75, 0.42, 0.27, 0, Math.PI, 0); c.fill(); c.fillStyle = '#8f8a7d'; for (let x = -0.9; x < -0.05; x += 0.13) c.fillRect(x, y0 - 0.62, 0.045, 0.5);
  box(2.15, 0.62, 2.35, '#35424b', 0.35); c.fillStyle = '#28333a'; c.fillRect(2.62, y0 - 2.5, 0.15, 2.5); box(3.05, 0.9, 1.15, '#7b3a2c', 0.75); c.fillStyle = '#7b3a2c'; c.fillRect(3.72, y0 - 2.3, 0.15, 1.3); box(3.95, 0.7, 0.9, '#8f4836', 0.7);
  c.strokeStyle = '#ffffff30'; c.lineWidth = 0.012; for (let k = 0; k < 420; k++) { const x = -m + rnd() * 2 * m, y = -m + rnd() * 2 * m, l = 0.14 + rnd() * 0.3; c.beginPath(); c.moveTo(x, y); c.lineTo(x - l * 0.25, y + l); c.stroke(); } c.restore();
}
