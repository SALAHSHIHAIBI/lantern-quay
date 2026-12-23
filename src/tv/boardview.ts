// Draws the harbour. Pure output from state: nothing here decides a rule.
import { BOARD, N, priceOf } from '../engine/board.ts';
import { toll } from '../engine/engine.ts';
import type { State } from '../engine/types.ts';
import { CAPTAINS, boat, coins, districtColor, icon } from '../ui/look.ts';

const W = 126, H = 108, GAP_X = 133, GAP_Y = 114;
type Pt = { x: number; y: number };
/** The quay is a bent loop with a cove in the top edge. Spaces are spread so that neighbours never overlap. */
function layout(): Pt[] {
  const curve = (t: number): Pt => {
    const c = Math.cos(t), n = Math.sin(t), p = (v: number) => Math.sign(v) * Math.abs(v) ** (2 / 4.2);
    const x = 960 + 872 * p(c), dent = Math.exp(-(((x - 1080) / 330) ** 2));
    return { x, y: 540 + 462 * p(n) + (n < 0 ? 62 * dent : -34 * Math.exp(-(((x - 760) / 300) ** 2))) };
  };
  const pts: Pt[] = [], M = 7200;
  for (let i = 0; i <= M; i++) pts.push(curve(Math.PI * 0.79 + (i / M) * Math.PI * 2));
  const len = [0];
  for (let i = 1; i <= M; i++) len.push(len[i - 1] + Math.max(Math.abs(pts[i].x - pts[i - 1].x) / GAP_X, Math.abs(pts[i].y - pts[i - 1].y) / GAP_Y));
  return Array.from({ length: N }, (_, k) => {
    const want = (k / N) * len[M], j = Math.max(1, len.findIndex(l => l >= want)), f = (want - len[j - 1]) / (len[j] - len[j - 1]);
    return { x: pts[j - 1].x + (pts[j].x - pts[j - 1].x) * f, y: pts[j - 1].y + (pts[j].y - pts[j - 1].y) * f };
  });
}
export const SPOTS = layout();
const mid = { x: 960, y: 545 };
/** Boats float on the inner side of their space, fanned out so that six can share it. */
export function berth(space: number, seat: number): Pt {
  const a = SPOTS[space], dx = mid.x - a.x, dy = mid.y - a.y, flat = Math.abs(dy) > 330;
  const k = (seat % 3) - 1, row = Math.floor(seat / 3);
  // Corner spaces have neighbours on two sides, so their boats sit diagonally inward.
  if (flat && Math.abs(dx) > 740) return { x: a.x + Math.sign(dx) * (108 + (k + 1) * 42), y: a.y + Math.sign(dy) * (52 + row * 36) };
  return flat ? { x: a.x + k * 42, y: a.y + Math.sign(dy) * (82 + row * 34) } : { x: a.x + Math.sign(dx) * (92 + row * 42), y: a.y + k * 36 };
}
function tile(i: number): string {
  const b = BOARD[i], { x, y } = SPOTS[i], pier = b.kind === 'pier', words = b.name.split(' '), priced = !pier && priceOf(i) > 0;
  const name = words.map((w, k) => `<text y="${(pier ? -6 : priced ? 1 : 18) + k * 20}" font-size="${w.length > 9 ? 17 : 19}">${w}</text>`).join('');
  const scallop = Array.from({ length: 7 }, (_, k) => `<path d="M${-W / 2 + k * 18} -30h18a9 9 0 0 1-18 0z" fill="${k % 2 ? '#fffaf0' : districtColor(i)}"/>`).join('');
  const roof = pier ? `<path d="M${-W / 2} -30v-14a10 10 0 0 1 10-10h${W - 20}a10 10 0 0 1 10 10v14z" fill="${districtColor(i)}"/>${scallop}` : '';
  return `<g class="tile" transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"><rect x="${-W / 2}" y="${-H / 2 + 6}" width="${W}" height="${H}" rx="11" fill="#0b4650" opacity=".45"/>
    <rect x="${-W / 2}" y="${-H / 2}" width="${W}" height="${H}" rx="11" fill="${b.kind === 'gate' ? '#ffe08a' : pier ? '#fff6e0' : '#f3e2bd'}"/>${roof}${pier ? '' : `<g transform="translate(0 ${priced ? -33 : -22}) scale(${priced ? 0.72 : 0.92})">${icon(i)}</g>`}${name}
    <g id="own${i}"></g><rect id="edge${i}" x="${-W / 2}" y="${-H / 2}" width="${W}" height="${H}" rx="11" fill="none" stroke="#22303a" stroke-width="2.500"/></g>`;
}
const ISLAND = `<g id="island" transform="translate(1440 700)"><ellipse cy="62" rx="215" ry="58" fill="#0b4650" opacity=".3"/><ellipse cy="50" rx="205" ry="56" fill="#ecd092"/><ellipse cx="-10" cy="38" rx="168" ry="42" fill="#6faa5a"/>
  <path d="M-150 20q-14-34 16-44 10-24 34-10 26 2 20 30 8 20-14 26z" fill="#3f8152"/><g stroke="#33251c" stroke-width="4" stroke-linejoin="round">
  <path d="M-34 34-20-170h56l14 204z" fill="#fff6e0"/><path d="M-30-24l5-48h71l3 48zM-22-118l3-38h53l2 38z" fill="#d63d28"/><path d="M-34-170h84v14h-84z" fill="#33251c"/><path d="M-18-218h52v48h-52z" fill="#ffd23f"/><path d="M-28-218 8-252l36 34z" fill="#d63d28"/>
  <path d="M-4 34V4a12 12 0 0 1 24 0v30z" fill="#6b4a2f"/><path d="M72 40V-10h86v50z" fill="#fff6e0"/><path d="M60-8 115-52l55 44z" fill="#1f6fc4"/><path d="M104 40V12h22v28z" fill="#6b4a2f"/></g><path d="M34-214 330-262v110L34-176z" fill="#fff3a8" opacity=".22"/><path d="M-18-214-300-262v110l282-24z" fill="#fff3a8" opacity=".22"/></g>`;
export function drawBoard(svg: SVGElement) {
  const path = `M${SPOTS.map(p => `${p.x.toFixed(0)} ${p.y.toFixed(0)}`).join('L')}z`;
  const wave = (x: number, y: number) => `<path d="M${x} ${y}q14-12 28 0t28 0" fill="none" stroke="#fff" stroke-width="3" opacity=".22" stroke-linecap="round"/>`;
  const waves = Array.from({ length: 46 }, (_, k) => wave((k * 397) % 1900, (k * 211) % 1070)).join('');
  svg.innerHTML = `<rect width="1920" height="1080" fill="#1c7f8c"/><path d="${path}" fill="#17717e"/>${waves}
    <path d="${path}" fill="none" stroke="#0b4650" stroke-width="66" stroke-linejoin="round" opacity=".4" transform="translate(0 9)"/>
    <path d="${path}" fill="none" stroke="#a8743f" stroke-width="60" stroke-linejoin="round"/><path d="${path}" fill="none" stroke="#7b5029" stroke-width="60" stroke-dasharray="2 15"/>
    ${ISLAND}${BOARD.map((_, i) => tile(i)).join('')}<g id="boats"></g>`;
}
const lantern = (x: number) => `<g transform="translate(${x} -43)"><path d="M-6-5h12l2 12H-8z" fill="#ffd23f" stroke="#33251c" stroke-width="2"/><path d="M-3-9h6v4h-6z" fill="#33251c"/></g>`;
const beacon = `<g transform="translate(0 -46)"><path d="M-34 0-9-5v8zM34 0 9-5v8z" fill="#fff3a8"/><path d="M-9-8h18l3 18h-24z" fill="#fffaf0" stroke="#33251c" stroke-width="2"/><path d="M-10 0h20l1 5h-22z" fill="#e8432e"/><circle cy="-7" r="6" fill="#ffd23f" stroke="#33251c" stroke-width="2"/></g>`;
export function drawDeeds(svg: SVGElement, s: State | null) {
  BOARD.forEach((b, i) => {
    if (!priceOf(i)) return;
    const d = s?.deeds[i], g = svg.querySelector(`#own${i}`)!, edge = svg.querySelector(`#edge${i}`)!;
    if (!d || d.owner < 0) { g.innerHTML = `<text y="44" font-size="18" style="font-weight:600">${priceOf(i)}</text>`; edge.setAttribute('stroke', '#22303a'); edge.setAttribute('stroke-width', '2.5'); return; }
    const c = CAPTAINS[d.owner];
    const label = d.pawned ? 'pawned' : b.kind === 'works' ? 'by dice' : coins(toll(s!, i));
    g.innerHTML = `<rect x="-46" y="26" width="92" height="25" rx="12.500" fill="${d.pawned ? '#7d8790' : c.color}"/><g transform="translate(-32 38.500) scale(.85)" fill="${d.owner === 2 ? '#22303a' : '#fff'}">${c.mark}</g>
      <text x="8" y="45" font-size="18" style="fill:${d.owner === 2 && !d.pawned ? '#22303a' : '#fff'}">${label}</text>${d.level === 4 ? beacon : [[], [0], [-13, 13], [-24, 0, 24]][d.level].map(lantern).join('')}`;
    edge.setAttribute('stroke', c.color); edge.setAttribute('stroke-width', '5');
  });
}
export function drawBoats(svg: SVGElement, seats: number[]) {
  svg.querySelector('#boats')!.innerHTML = seats.map(p => `<g class="boat" id="boat${p}">${boat(p)}</g>`).join('');
}
export function placeBoat(svg: SVGElement, p: number, space: number) {
  const b = berth(space, p), el = svg.querySelector<SVGGElement>(`#boat${p}`);
  if (el) el.style.transform = `translate(${b.x}px,${b.y}px)`;
}
