// Classic as a solid table: the printed board becomes an object, with felt and a rim for the dice, models on the spaces,
// and a place for each player's money and deeds. Shares its print, pieces and measures with the flat scene.
import {
  BoxGeometry, ConeGeometry, CylinderGeometry, DirectionalLight, ExtrudeGeometry, Group, HemisphereLight, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, PlaneGeometry, Shape, SphereGeometry, TorusGeometry, Vector3,
  type BufferGeometry, type CanvasTexture, type Material,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { Place, SolidLook, Words } from '../../client/contract.ts';
import { DIE_FACES, canvas, die, join, tint, wood } from '../../client/three/parts.ts';
import { BOARD, STATION_RENT } from '../../engine/board.ts';
import { CORNER, PIECES, at, lathe, place, print, standAt, wedge } from './scene.ts';

const SIDE = 9 + 2 * CORNER, TOP = 0.16, DESK = -0.18, IN = SIDE / 2 - CORNER, CURB = 0.055, BRASS = '#d9a93a', DARK = '#23282c', PAPER = '#fbf6e6', INK = '#1d2b25', TITLE = 'Josefin, sans-serif';
type G = BufferGeometry;
const box = (w: number, h: number, d: number, c: string, x = 0, y = 0, z = 0, ry = 0) => tint(new BoxGeometry(w, h, d), c, at(x, y + h / 2, z, 0, ry)), rod = (r: number, h: number, c: string, x = 0, y = 0, z = 0, r2 = r, n = 16) => tint(new CylinderGeometry(r2, r, h, n), c, at(x, y + h / 2, z)), ball = (r: number, c: string, x = 0, y = 0, z = 0) => tint(new SphereGeometry(r, 18, 12), c, at(x, y, z));
/** Moves shapes made for the bottom side to where a space is. */
const on = (i: number, x: number, z: number, parts: G[]) => { const p = place(i, x, z, 0, 0); return parts.map(g => g.rotateY(p.turn).translate(p.x, p.y, p.z)); };

// ---- How each piece gets about ----
const wave = (x: number) => Math.sin(x * Math.PI), GAITS: ReturnType<NonNullable<SolidLook['gait']>>[] = [
  g => ({ roll: g.bend * 0.38, pitch: -g.push * 0.2, yaw: g.bend * 0.45, y: 0.012 * g.free * Math.abs(wave(g.steps * 9)) }), // the car drives, squats as it pulls away, and slides its tail out in corners
  g => ({ y: g.free * (0.1 + 0.06 * wave(g.steps)), pitch: g.free * 0.15 * wave(g.steps + 0.5) - g.push * 0.1, roll: g.free * 0.1 * wave(g.steps * 0.7) + g.bend * 0.3 }), // the boat rides the swell
  g => ({ y: g.free * 0.42, roll: g.free * 0.16, yaw: Math.PI * 2 * Math.max(1, Math.round(g.of * 0.45)) * (g.steps / g.of), pitch: g.free * 0.1 }), // the hat is thrown, spinning
  g => ({ y: g.free * 0.05 * Math.abs(wave(g.steps * 2)), roll: g.free * 0.13 * wave(g.steps * 2), pitch: g.free * 0.07 * wave(g.steps * 2 + 0.5) - g.push * 0.1, yaw: g.free * 0.1 * wave(g.steps * 2) }), // the teapot shuffles, full to the brim
  g => ({ y: g.free * 0.16 * Math.abs(wave(g.steps)), roll: g.free * 0.34 * wave(g.steps) }), // the bell swings from side to side
  g => ({ y: g.free * 0.09 * Math.abs(wave(g.steps * 2)), roll: g.free * 0.24 * wave(g.steps * 2), yaw: g.free * -0.2 * wave(g.steps * 2), pitch: g.free * -0.05 }), // the duck waddles
  g => ({ y: g.free * 0.3, yaw: Math.PI * 2 * (g.steps / g.of), pitch: g.push < 0 ? -g.push * 0.3 : 0 }), // the crown floats past, turning to be admired, and bows
  g => ({ y: g.free * (0.95 + 0.12 * wave(g.steps * 0.8)), roll: g.free * 0.2 * wave(g.steps * 0.8) + g.bend * 0.3, pitch: 0.16 * g.speed, yaw: g.free * 0.3 * wave(g.steps * 0.5) }), // the umbrella is carried off by the wind
];

// ---- What stands on the spaces ----
const train = () => [box(0.92, 0.03, 0.34, '#6b6257'), ...[-0.09, 0.09].map(z => box(0.92, 0.02, 0.02, '#b9bec2', 0, 0.03, z)), tint(new CylinderGeometry(0.1, 0.1, 0.44, 20), '#7d1f1b', at(-0.1, 0.22, 0, 0, 0, Math.PI / 2)), box(0.24, 0.27, 0.24, '#7d1f1b', 0.22, 0.1), box(0.28, 0.03, 0.28, DARK, 0.22, 0.37), box(0.12, 0.09, 0.25, '#ffe39a', 0.22, 0.23), box(0.66, 0.05, 0.2, DARK, 0, 0.08), rod(0.035, 0.15, DARK, -0.24, 0.28, 0, 0.05), ball(0.045, BRASS, -0.08, 0.32), tint(new CylinderGeometry(0.105, 0.105, 0.03, 20), BRASS, at(-0.32, 0.22, 0, 0, 0, Math.PI / 2)), ...[-0.24, -0.06, 0.22].flatMap(x => [-0.11, 0.11].map(z => tint(new CylinderGeometry(0.065, 0.065, 0.03, 18), '#c9402f', at(x, 0.1, z, Math.PI / 2)))), tint(wedge([-0.42, 0.05, -0.32, 0.05, -0.32, 0.14], 0.18, 0.005), DARK)];
const power = () => [box(0.6, 0.18, 0.3, '#8f4a35'), box(0.64, 0.03, 0.34, '#5d3023', 0, 0.18), ...[-0.18, 0.02].map(x => rod(0.055, 0.42, '#d8cbb6', x, 0.18, 0, 0.04)), ...[-0.18, 0.02].map(x => rod(0.045, 0.05, '#c9402f', x, 0.5, 0)), ...[-0.2, -0.06, 0.08, 0.22].map(x => box(0.07, 0.08, 0.02, '#ffe39a', x, 0.05, 0.15)), tint(wedge([0.04, 0.2, -0.09, 0, 0, 0, -0.05, -0.2, 0.1, 0.04, 0.01, 0.04], 0.03, 0.006), '#f5c21b', at(0.24, 0.42, 0))];
const water = () => [...[-0.12, 0.12].flatMap(x => [-0.1, 0.1].map(z => rod(0.018, 0.26, '#59636a', x, 0, z))), rod(0.2, 0.2, '#2f7fb8', 0, 0.26, 0, 0.2, 28), tint(new ConeGeometry(0.23, 0.12, 28), '#1d4a6b', at(0, 0.52, 0)), rod(0.205, 0.025, '#d8e6ee', 0, 0.34, 0, 0.205, 28), rod(0.03, 0.28, '#59636a')];
const chest = () => [box(0.44, 0.17, 0.28, '#8a5527'), tint(new CylinderGeometry(0.14, 0.14, 0.44, 24, 1, false, 0, Math.PI), '#9c6430', at(0, 0.17, 0, 0, Math.PI / 2 * 0, Math.PI / 2)), ...[-0.16, 0.16].map(x => box(0.04, 0.175, 0.295, BRASS, x)), box(0.07, 0.09, 0.02, BRASS, 0, 0.11, 0.145), ...[[-0.3, 0.1], [0.31, 0.06], [0.27, -0.08]].map(([x, z], k) => rod(0.05, 0.03 + k * 0.02, '#f0c23c', x, 0, z))];
const coins = () => [[-0.2, 0, 6], [0, 0.03, 9], [0.2, -0.01, 4]].flatMap(([x, z, n]) => Array.from({ length: n }, (_, k) => rod(0.09, 0.03, k % 2 ? '#e8b93a' : '#c9932a', x + ((k * 7) % 3 - 1) * 0.006, k * 0.033, z, 0.09, 22)));
const police = () => [box(0.36, 0.62, 0.36, '#21407c'), box(0.42, 0.05, 0.42, '#182f5c', 0, 0.62), box(0.42, 0.04, 0.42, '#182f5c'), ...[0, 1, 2, 3].map(k => tint(new BoxGeometry(0.24, 0.13, 0.01), '#fff3c4', at(k % 2 ? 0 : 0, 0.48, 0.183))).map((g, k) => g.rotateY((k * Math.PI) / 2))];

const TOWN = -4.02;
const mark = (c: CanvasRenderingContext2D, s: string, x: number, y: number, size: number, max: number, weight = 700) => { c.font = `${weight} ${size}px ${TITLE}`; const w = c.measureText(s).width; if (w > max) c.font = `${weight} ${(size * max) / w}px ${TITLE}`; c.fillText(s, x, y); };
/** Green cloth with a gold line, the name of the game, and a compass of streets in the middle. */
function felt(w: Words) {
  const S = 1536; let seed = 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  return canvas(S, S, c => {
    c.fillStyle = '#17573f'; c.fillRect(0, 0, S, S); for (let i = 0; i < 26000; i++) { c.globalAlpha = 0.05 + rnd() * 0.07; c.fillStyle = rnd() < 0.5 ? '#0b3a28' : '#2f8a66'; c.fillRect(rnd() * S, rnd() * S, 1 + rnd() * 5, 1 + rnd() * 2); } c.globalAlpha = 1;
    const g = c.createRadialGradient(S / 2, S / 2, S * 0.2, S / 2, S / 2, S * 0.75); g.addColorStop(0, '#0000'); g.addColorStop(1, '#0007'); c.fillStyle = g; c.fillRect(0, 0, S, S); c.strokeStyle = '#d9b45a'; c.fillStyle = '#e5c474'; c.lineWidth = 5; c.strokeRect(62, 62, S - 124, S - 124); c.lineWidth = 2; c.strokeRect(78, 78, S - 156, S - 156);
    c.textAlign = 'center'; c.textBaseline = 'middle'; const [a, ...rest] = w.title.toUpperCase().split(' '); mark(c, a, S / 2, 232, 128, 620); mark(c, rest.join(' '), S / 2, 352, 128, 620);
    c.save(); c.translate(S / 2, S * 0.62); c.globalAlpha = 0.5; c.lineWidth = 4; for (const r of [330, 312, 150]) { c.beginPath(); c.arc(0, 0, r, 0, 7); c.stroke(); } for (let k = 0; k < 16; k++) { c.rotate(Math.PI / 8); c.beginPath(); c.moveTo(0, -(k % 2 ? 230 : 300)); c.lineTo(k % 2 ? 20 : 34, -160); c.lineTo(k % 2 ? -20 : -34, -160); c.closePath(); if (k % 2) c.stroke(); else c.fill(); } c.restore();
  });
}
const NOTE_COLORS: Record<number, string> = { 500: '#e9b44c', 100: '#d98a72', 50: '#8fa9d6', 20: '#83bd86', 10: '#e6d272', 5: '#e3a7b8', 1: '#ece7da' };

export async function solid(words: Words): Promise<SolidLook> {
  await Promise.all(['700 40px Figtree', '800 40px Figtree', '900 40px Figtree', '700 40px Josefin', '600 40px Josefin'].map(f => document.fonts.load(f, 'A£'))).catch(() => {});
  const lift = (g: G) => { const w = 0.21, d = 0.21; void g; return [box(w, 0.17, d, '#2c9c5a'), tint(wedge([-0.13, 0.17, 0.13, 0.17, 0, 0.31], 0.23, 0.006), '#14532f'), box(0.035, 0.1, 0.035, '#8f4a35', 0.06, 0.22, -0.04), box(0.05, 0.09, 0.012, '#ffe9a8', 0.045, 0.05, 0.104), box(0.045, 0.1, 0.012, '#5b3a1c', -0.045, 0, 0.104)]; };
  const house = join(lift(new BoxGeometry())), hotel = join([box(0.66, 0.3, 0.25, '#c42b22'), box(0.72, 0.04, 0.31, '#7d1712', 0, 0.3), ...[0.06, 0.18].flatMap(y => [-0.24, -0.12, 0, 0.12, 0.24].map(x => box(0.06, 0.085, 0.262, '#ffe9a8', x, y))), box(0.16, 0.03, 0.12, BRASS, 0, 0.14, 0.16)]);
  const flagpole = join([box(0.9, 0.05, 0.13, '#fff')], { roughness: 0.4 });
  const paper = new MeshStandardMaterial({ color: '#efe7d0', roughness: 0.8 }), faces = new Map<string, Material>(), wide = new BoxGeometry(1.7, 0.035, 1.05);
  const faced = (g: BoxGeometry, top: Material, under: Material = paper) => { const m = new Mesh(g, [paper, paper, top, under, paper, paper]); m.castShadow = true; m.receiveShadow = true; return m; };
  const picture = (key: string, w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, rough = 0.6) => { let m = faces.get(key); if (!m) { m = new MeshStandardMaterial({ map: canvas(w, h, draw), roughness: rough }); faces.set(key, m); } return m; };
  const deck = (d: number): Place => ({ x: (d ? 1 : -1) * 3.12, y: TOP + 0.31, z: -2.95, w: 1.7, d: 1.05, turn: 0 }), back = (d: number) => picture(`back${d}`, 512, 316, c => { c.fillStyle = words.decks[d].color; c.fillRect(0, 0, 512, 316); c.strokeStyle = '#fff'; c.lineWidth = 6; c.strokeRect(18, 18, 476, 280); c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; mark(c, words.decks[d].name.toUpperCase(), 256, 165, 92, 420); });
  // All deeds share one picture, so that a table full of them stays cheap to draw.
  const list = BOARD.flatMap((b, i) => ('price' in b ? [i] : [])), CW = 300, CH = 420, sheet = new MeshStandardMaterial({ roughness: 0.6 });
  const deed = (i: number) => {
    sheet.map ??= canvas(CW * 7, CH * 4, c => list.forEach((k, n) => { c.save(); c.translate((n % 7) * CW, Math.floor(n / 7) * CH); c.scale(CW / 360, CH / 504); drawDeed(c, k, words); c.restore(); }));
    const n = list.indexOf(i), g = new BoxGeometry(1, 0.03, 1.4), uv = g.attributes.uv; for (let k = 0; k < uv.count; k++) { const top = k >= 8 && k < 12, u = top ? uv.getX(k) : 0.02, v = top ? uv.getY(k) : 0.02; uv.setXY(k, ((n % 7) + u) / 7, 1 - (Math.floor(n / 7) + 1 - v) / 4); }
    const m = new Mesh(g, sheet); m.receiveShadow = true; return m;
  };
  const felts = { x: 0, y: TOP + 0.03, z: 0.95, w: 7.9, h: 0, d: 5.7 };
  return {
    async build(scene, sharp) {
      const S = sharp ? 4096 : 2048, map = canvas(S, S, c => print(c, S, words, true)) as CanvasTexture; map.anisotropy = 16;
      const grain = wood('#7a4726', '#2c1509', 2.2, 5); grain.anisotropy = 8; const desk = new Mesh(new RoundedBoxGeometry(27, 0.9, 23, 4, 0.4), new MeshStandardMaterial({ map: grain, roughness: 0.42, metalness: 0 })); desk.position.y = DESK - 0.45; desk.receiveShadow = true;
      { const p = desk.geometry.attributes.position, uv = desk.geometry.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 12, p.getZ(i) / 12 + p.getY(i) / 12); }
      const floor = new Mesh(new PlaneGeometry(140, 140).rotateX(-Math.PI / 2), new MeshStandardMaterial({ color: '#2a1d18', roughness: 1 })); floor.position.y = -14;
      const under = new Mesh(new PlaneGeometry(SIDE + 3.4, SIDE + 3.4).rotateX(-Math.PI / 2), new MeshBasicMaterial({ map: canvas(256, 256, c => { c.filter = 'blur(13px)'; c.fillStyle = '#000'; c.fillRect(30, 30, 196, 196); }), transparent: true, opacity: 0.75, depthWrite: false })); under.position.y = DESK + 0.004;
      const top = new Mesh(new PlaneGeometry(SIDE, SIDE).rotateX(-Math.PI / 2), new MeshStandardMaterial({ map, roughness: 1, envMapIntensity: 0.6 })); top.position.y = TOP; top.receiveShadow = true;
      const cloth = new Mesh(new PlaneGeometry(IN * 2, IN * 2).rotateX(-Math.PI / 2), new MeshStandardMaterial({ map: felt(words), roughness: 0.95 })); cloth.position.y = TOP + 0.03; cloth.receiveShadow = true;
      const body = new Mesh(new RoundedBoxGeometry(SIDE + 0.36, 0.34, SIDE + 0.36, 4, 0.1), new MeshPhysicalMaterial({ color: '#12382a', roughness: 0.35, clearcoat: 0.6, clearcoatRoughness: 0.25 })); body.position.y = TOP - 0.175; body.castShadow = body.receiveShadow = true;
      const R = IN - 0.06, rim = join([-1, 1].flatMap(s => [tint(new RoundedBoxGeometry(IN * 2, 0.17, 0.12, 2, 0.04), '#8a5a2e', at(0, TOP + 0.085, s * R)), tint(new RoundedBoxGeometry(0.12, 0.17, IN * 2, 2, 0.04), '#8a5a2e', at(s * R, TOP + 0.085, 0))]), { roughness: 0.35 });
      // On the spaces only a low strip of colour. Everything taller lives in a little town along the back of the middle, where it hides nothing.
      const put = (x: number, parts: G[], size = 1) => parts.map(g => g.scale(size, size, size).translate(x, TOP + 0.03, TOWN)), cottage = (c: string, roof: string) => [box(0.34, 0.24, 0.26, c), tint(wedge([-0.21, 0.24, 0.21, 0.24, 0, 0.42], 0.3, 0.006), roof), box(0.06, 0.12, 0.01, '#5b3a1c', 0.07, 0, 0.13), box(0.07, 0.07, 0.01, '#ffe9a8', -0.07, 0.09, 0.13)];
      const models = join([...BOARD.flatMap((b, i) => (b.kind === 'street' ? on(i, 0, -CORNER / 2 + 0.19, [tint(new RoundedBoxGeometry(0.96, CURB * 2, 0.36, 2, 0.02), words.groups[b.group].color)]) : [])),
        ...put(-3.75, police()), ...put(-3.2, cottage('#e8d3a8', '#8f4a35')), ...put(-2.72, cottage('#b9cfd6', '#3f5a66')), ...put(-1.8, train(), 1.1), ...put(-0.85, water()), ...put(-0.32, cottage('#e3b8a0', '#7d3a2a')), ...put(0.15, cottage('#d8dcc0', '#4f6b3c')), ...put(0.85, power()), ...put(1.6, cottage('#e8d3a8', '#3f5a66')), ...put(2.15, chest()), ...put(2.8, coins()), ...put(3.35, cottage('#b9cfd6', '#8f4a35')), ...put(3.85, cottage('#e3b8a0', '#4f6b3c'))], { roughness: 0.4 });
      const lamp = new Mesh(new SphereGeometry(0.07, 16, 12), new MeshStandardMaterial({ color: '#5aa0ff', emissive: '#2f7dff', emissiveIntensity: 2.5 })), p = { x: -3.75, z: TOWN }; lamp.position.set(p.x, TOP + 0.75, p.z);
      const stacks = [0, 1].map(d => { const s = deck(d), g = new Group(); g.add(join(Array.from({ length: 8 }, (_, k) => tint(new BoxGeometry(1.7, 0.028, 1.05), k % 2 ? '#fffaf0' : '#d9cfb8', at(0, 0.045 + k * 0.031, 0, 0, (((k * 7) % 5) - 2) * 0.012))), { roughness: 0.7 })); const t = faced(wide, back(d)); t.position.y = 0.3; g.add(t); g.position.set(s.x, TOP + 0.02, s.z); return g; });
      const mug = join([tint(lathe([0, 0.02, 0.5, 0.02, 0.56, 0.1, 0.56, 1.1, 0.5, 1.12, 0.48, 1.05, 0.48, 0.92, 0, 0.92]), '#e9e2d0', at(8.6, DESK, -5.4)), tint(new CylinderGeometry(0.47, 0.47, 0.02, 32), '#7a4420', at(8.6, DESK + 0.95, -5.4)), tint(new TorusGeometry(0.3, 0.07, 12, 24), '#e9e2d0', at(9.25, DESK + 0.58, -5.4)), tint(lathe([0, 0, 0.95, 0, 1, 0.04, 0.95, 0.08, 0, 0.05]), '#8f2f27', at(8.6, DESK, -5.4))], { roughness: 0.4 });
      const bank = words.phrases.bank, sign = plaque(bank[0].toUpperCase() + bank.slice(1), '#3b2a18', '#f1d488', true); { const s = seat(-1, 4); sign.position.set(s.x, s.y, s.z - 1.28); sign.scale.setScalar(s.w / 2.9); }
      // A lamp low at the back left: long soft shadows are what makes things look solid. Most of the light is even, and the print is matt, so that it can be read everywhere.
      const sun = new DirectionalLight('#fff0dc', 2.5); sun.position.set(-9.5, 13, -5); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 10, bottom: -10, near: 4, far: 34 }); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.025; sun.shadow.radius = 4; const fill = new DirectionalLight('#a9c4ff', 0.55); fill.position.set(8, 9, 12);
      scene.add(floor, desk, under, body, top, cloth, rim, models, lamp, ...stacks, mug, sign, sun, fill, new HemisphereLight('#fff6ea', '#4a3a2c', 0.95));
    },
    stand: standAt, frame: [[-6.36, 0, -6.36], [6.36, 0, -6.36], [-6.36, 0, 6.36], [6.36, 0, 6.36], [-5, 0.9, -5.7], [5, 0.9, -5.7]],
    area: i => place(i, 0, 0, i % 10 ? 1 : CORNER, CORNER),
    token(t) {
      const c = words.tokens[t].color, m = join([...PIECES[t](c).map(g => g.rotateY(Math.PI).scale(0.54, 0.54, 0.54).translate(0, 0.06, 0)), rod(0.29, 0.045, DARK, 0, 0, 0, 0.28, 40), rod(0.265, 0.025, c, 0, 0.045, 0, 0.25, 40)]); m.material = new MeshPhysicalMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.15, clearcoat: 1, clearcoatRoughness: 0.12 }); const g = new Group(); g.add(m); return g;
    },
    gait: t => GAITS[t],
    site: (i, k) => place(i, k === 'hotel' ? 0 : (k - 1.5) * 0.236, -CORNER / 2 + 0.19, 0.2, 0.2, TOP + CURB),
    house: { geometry: house.geometry, material: house.material as Material }, hotel: { geometry: hotel.geometry, material: hotel.material as Material }, marker: { geometry: flagpole.geometry, material: flagpole.material as Material }, markerAt: i => place(i, 0, CORNER / 2 + 0.085, 0.72, 0.13, TOP - 0.02),
    dice: { make: () => die(0.72, '#fffaf0', '#20262b', '#b8312a'), size: 0.72, faces: DIE_FACES, tray: { ...felts, turn: 0 }, gravity: 25, bounce: 0.4 },
    step() {}, stepMs: 400, corners: [[-6.45, 0, -6.4], [6.45, 0, -6.4], [-6.45, 0, 6.4], [6.45, 0, 6.4], [-5, 0.3, -8.9], [5, 0.3, -8.9], [-5, 0, 8.7], [5, 0, 8.7]], angle: [0, 0.86, 1], follow: 14,
    felt: felts, solids: [0, 1].map(d => { const s = deck(d); return { x: s.x, y: TOP, z: s.z, w: 1.75, h: 0.34, d: 1.1 }; }), deck, seat, plaque, standAt: z => (z < 0 ? -1.28 : -0.83),
    note: { geometry: new BoxGeometry(0.34, 0.02, 0.7), w: 0.34, thick: 0.022, material: v => new MeshStandardMaterial({ roughness: 0.75, map: canvas(128, 256, c => { const ink = '#2b3a33'; c.fillStyle = NOTE_COLORS[v]; c.fillRect(0, 0, 128, 256); c.strokeStyle = ink; c.lineWidth = 3; c.strokeRect(9, 9, 110, 238); c.globalAlpha = 0.35; for (const r of [48, 40, 32]) { c.beginPath(); c.ellipse(64, 128, r * 0.95, r * 1.35, 0, 0, 7); c.stroke(); } c.globalAlpha = 1; c.fillStyle = ink; c.textAlign = 'center'; c.textBaseline = 'middle'; mark(c, String(v), 64, 134, 62, 84); mark(c, String(v), 64, 38, 30, 90); mark(c, String(v), 64, 224, 30, 90); }) }) },
    deed,
    card: d => faced(wide, picture(`front${d}`, 512, 316, c => { c.fillStyle = PAPER; c.fillRect(0, 0, 512, 316); c.strokeStyle = words.decks[d].color; c.lineWidth = 16; c.strokeRect(14, 14, 484, 288); c.fillStyle = INK; c.textAlign = 'center'; c.textBaseline = 'middle'; mark(c, words.decks[d].name, 256, 165, 84, 420); }), back(d)),
  };
}
function drawDeed(c: CanvasRenderingContext2D, i: number, words: Words) {
  const b = BOARD[i], color = b.kind === 'street' ? words.groups[b.group].color : b.kind === 'station' ? words.kinds.stationColor : words.kinds.utilityColor; c.fillStyle = PAPER; c.fillRect(0, 0, 360, 504); c.fillStyle = color; c.fillRect(18, 18, 324, 150); c.strokeStyle = INK; c.lineWidth = 5; c.strokeRect(18, 18, 324, 468); c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
  const lines = words.spaces[i].toUpperCase().split(' '); c.fillStyle = '#fff'; c.strokeStyle = '#0008'; lines.forEach((l, k) => { const y = 98 + (k - (lines.length - 1) / 2) * 54; c.font = `700 50px ${TITLE}`; c.lineWidth = 7; c.strokeText(l, 180, y, 290); c.fillText(l, 180, y, 290); });
  const say = (k: 'd-rent' | 'house' | 'hotel') => words.phrases[k][0].toUpperCase() + words.phrases[k].slice(1), rows: [string, string][] = b.kind === 'street' ? [[say('d-rent'), words.money(b.rent[0])], [`1 ${words.phrases.house}`, words.money(b.rent[1])], [say('hotel'), words.money(b.rent[5])]] : b.kind === 'station' ? [[say('d-rent'), words.money(STATION_RENT[1])], ['× 4', words.money(STATION_RENT[4])]] : [];
  c.fillStyle = INK; rows.forEach(([a, n], k) => { c.font = `600 34px ${TITLE}`; c.textAlign = 'left'; c.fillText(a, 44, 218 + k * 56); c.textAlign = 'right'; c.fillText(n, 316, 218 + k * 56); }); c.textAlign = 'center'; if ('price' in b) mark(c, words.money(b.price), 180, 428, 74, 280);
}
/** Front row and back row, with the bank in the middle at the back. */
function seat(i: number, n: number): Place {
  const few = n <= 4, F = 7.5, w = i < 0 ? (few ? 2.6 : 2) : few ? 2.9 : 2.1, list = few ? [[-3.3, F], [-3.3, -F], [3.3, -F], [3.3, F]] : [[-3.4, F], [-4.75, -F], [-2.35, -F], [2.35, -F], [4.75, -F], [3.4, F], [1.1, F], [-1.1, F]], [x, z] = i < 0 ? [0, -F] : list[i]; return { x, y: DESK, z, w, d: 0.7, turn: 0 };
}
/** A name on a small brass stand, leaning towards the camera. Its first child is the lit face. */
function plaque(name: string, color: string, ink: string, back: boolean): Mesh {
  const lean = back ? 1.02 : 0.42, high = back ? 0.26 : 0.1;
  const base = join([tint(new RoundedBoxGeometry(2.8, 0.12, 0.5, 2, 0.05), '#b98a35', at(0, high, 0, lean))], { roughness: 0.3, metalness: 0.6 }), map = canvas(1024, 168, c => { c.fillStyle = color; c.fillRect(0, 0, 1024, 168); c.fillStyle = ink; c.textAlign = 'center'; c.textBaseline = 'middle'; mark(c, name, 512, 92, 118, 940); });
  const face = new Mesh(new PlaneGeometry(2.68, 0.42).rotateX(-Math.PI / 2 + lean), new MeshStandardMaterial({ map, emissiveMap: map, emissive: '#fff', emissiveIntensity: 0.04, roughness: 0.5 })); face.position.copy(new Vector3(0, high, 0)).add(new Vector3(0, Math.cos(lean), Math.sin(lean)).multiplyScalar(0.064)); base.add(face); return base;
}
