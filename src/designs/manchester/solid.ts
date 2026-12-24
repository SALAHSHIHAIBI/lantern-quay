// Manchester as a solid table: a brick-edged board on a dark pub table with a living city in the middle. The spaces themselves stay flat,
// so that every name can be read. Shares its print and shapes with the flat scene.
import {
  BoxGeometry, CylinderGeometry, DirectionalLight, Group, HemisphereLight, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, PlaneGeometry, RepeatWrapping, TorusGeometry, Vector3, type CanvasTexture, type Material,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Place, SolidLook, Words } from '../../client/contract.ts';
import { DIE_FACES, canvas, die, join, tint, wood } from '../../client/three/parts.ts';
import { BOARD, STATION_RENT } from '../../engine/board.ts';
import { ROOFS, ROOF_Y, SQUARE, city, type City, type Models } from './city.ts';
import { BEE, BRICK, CORNER, INK, SIDE, STONE, TITLE, TOP, bee, dice, hexagon, mark, place, print, standAt, type C } from './print.ts';
import { fonts, model } from './scene.ts';
import { DARK, PIECES, STEEL, at, board, lathe, mill, rod, terrace, type G } from './shapes.ts';

const DESK = -0.18, IN = SIDE / 2 - CORNER, CURB = 0.055;
/** Moves shapes made for the bottom side to where a space is. */
const on = (i: number, x: number, z: number, parts: G[]) => { const p = place(i, x, z, 0, 0); return parts.map(g => g.rotateY(p.turn).translate(p.x, p.y, p.z)); };

const wave = (x: number) => Math.sin(x * Math.PI), GAITS: ReturnType<NonNullable<SolidLook['gait']>>[] = [
  g => ({ y: g.free * (0.42 + 0.07 * wave(g.steps * 1.3)), roll: g.bend * 0.4 + g.free * 0.1 * wave(g.steps * 9), pitch: 0.14 * g.speed, yaw: g.free * 0.3 * wave(g.steps * 0.7) }), // the bee flies, never quite straight
  g => ({ roll: g.bend * 0.16 + g.free * 0.025 * wave(g.steps * 4), pitch: -g.push * 0.06, yaw: g.bend * 0.12 }), // the tram runs on its rails and rocks over the points
  g => ({ y: g.free * 0.34, roll: g.free * 0.22 * wave(g.steps * 0.8), yaw: Math.PI * 2 * Math.max(1, Math.round(g.of * 0.4)) * (g.steps / g.of) }), // the hat is thrown over the crowd
  g => ({ y: g.free * 0.04 * Math.abs(wave(g.steps * 2)), roll: g.free * 0.12 * wave(g.steps * 2), pitch: g.free * 0.06 * wave(g.steps * 2 + 0.5) - g.push * 0.12 }), // the brew is carried by somebody in a hurry
  g => ({ y: g.free * 0.2 * Math.abs(wave(g.steps)), tall: g.free * 0.16 * (Math.abs(wave(g.steps)) - 0.45) }), // the barm bounces
  g => ({ y: g.free * 0.05 * Math.abs(wave(g.steps * 2)), roll: g.free * 0.2 * wave(g.steps * 2), yaw: g.free * -0.16 * wave(g.steps * 2), pitch: g.speed * 0.14 }), // the goose marches at you, head down
  g => ({ yaw: g.free * 0.24 * wave(g.steps * 1.5) + g.bend * 0.5, roll: g.free * 0.03 * wave(g.steps * 11), y: 0.012 * g.free * Math.abs(wave(g.steps * 11)) }), // the trolley has one bad wheel
  g => ({ y: g.free * 0.16, yaw: Math.PI * 2 * Math.max(1, Math.round(g.of * 0.55)) * (g.steps / g.of), roll: g.bend * 0.3 }), // the record spins at 33 and a third, more or less
];
/** Brick courses for the edge of the board. */
function bricks() {
  const rnd = dice(9), t = canvas(512, 128, c => { c.fillStyle = '#b9a999'; c.fillRect(0, 0, 512, 128); for (let r = 0; r < 4; r++) for (let k = -1; k < 8; k++) { c.fillStyle = `hsl(${9 + rnd() * 8} ${42 + rnd() * 12}% ${31 + rnd() * 9}%)`; c.fillRect(k * 64 + (r % 2) * 32 + 2, r * 32 + 2, 60, 28); } });
  t.wrapS = t.wrapT = RepeatWrapping; return t;
}
const NOTE_COLORS: Record<number, string> = { 500: '#e9b44c', 100: '#d98a72', 50: '#8fa9d6', 20: '#83bd86', 10: '#e6d272', 5: '#e3a7b8', 1: '#ece7da' };

/** A second look can bring better models. */
export async function solid(words: Words, own?: Models): Promise<SolidLook & { middle: City }> {
  await fonts();
  const paper = new MeshStandardMaterial({ color: '#e9e6dc', roughness: 0.8 }), faces = new Map<string, Material>(), wide = new BoxGeometry(1.7, 0.035, 1.05);
  const faced = (top: Material, under: Material) => { const m = new Mesh(wide, [paper, paper, top, under, paper, paper]); m.castShadow = m.receiveShadow = true; return m; };
  const picture = (key: string, draw: (c: C) => void) => { let m = faces.get(key); if (!m) { m = new MeshStandardMaterial({ map: canvas(512, 316, c => { c.textAlign = 'center'; c.textBaseline = 'middle'; draw(c); }), roughness: 0.6 }); faces.set(key, m); } return m; };
  const back = (d: number) => picture(`back${d}`, c => { c.fillStyle = words.decks[d].color; c.fillRect(0, 0, 512, 316); c.strokeStyle = '#ffffff38'; c.lineWidth = 4; for (let r = -1; r < 7; r++) for (let k = -1; k < 9; k++) { hexagon(c, k * 69.3 + (r % 2 ? 34.6 : 0), r * 60, 40); c.stroke(); } c.strokeStyle = '#fff'; c.lineWidth = 6; c.strokeRect(18, 18, 476, 280); c.fillStyle = '#fff'; mark(c, words.decks[d].name.toUpperCase(), 256, 165, 84, 420); });
  const front = (d: number) => picture(`front${d}`, c => { c.fillStyle = STONE; c.fillRect(0, 0, 512, 316); c.strokeStyle = words.decks[d].color; c.lineWidth = 16; c.strokeRect(14, 14, 484, 288); c.fillStyle = INK; mark(c, words.decks[d].name, 256, 165, 84, 420); });
  const deck = (d: number): Place => ({ x: ROOFS[d][0], y: TOP + ROOF_Y + 0.27, z: ROOFS[d][1], w: 1.24, d: 0.77, turn: 0 }), felt = { x: SQUARE.x, y: TOP + 0.03, z: SQUARE.z, w: SQUARE.w, h: 0, d: SQUARE.d };
  // All deeds share one picture, so that a table full of them stays cheap to draw.
  const list = BOARD.flatMap((b, i) => ('price' in b ? [i] : [])), CW = 300, CH = 420, sheet = new MeshStandardMaterial({ roughness: 0.6 });
  const middle = city(words, own);
  return {
    middle,
    build(scene, sharp) {
      const S = sharp ? 4096 : 2048, map = canvas(S, S, c => print(c, S, words, true)) as CanvasTexture; map.anisotropy = 16;
      const grain = wood('#54392a', '#170d07', 2.2, 5); grain.anisotropy = 8; const desk = new Mesh(new RoundedBoxGeometry(27, 0.9, 23, 4, 0.4), new MeshStandardMaterial({ map: grain, roughness: 0.75 })); desk.position.y = DESK - 0.45; desk.receiveShadow = true;
      { const p = desk.geometry.attributes.position, uv = desk.geometry.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 12, p.getZ(i) / 12 + p.getY(i) / 12); }
      const floor = new Mesh(new PlaneGeometry(140, 140).rotateX(-Math.PI / 2), new MeshStandardMaterial({ color: '#1c1a1b', roughness: 1 })); floor.position.y = -14;
      const under = new Mesh(new PlaneGeometry(SIDE + 3.4, SIDE + 3.4).rotateX(-Math.PI / 2), new MeshBasicMaterial({ map: canvas(256, 256, c => { c.filter = 'blur(13px)'; c.fillStyle = '#000'; c.fillRect(30, 30, 196, 196); }), transparent: true, opacity: 0.75, depthWrite: false })); under.position.y = DESK + 0.004;
      const top = new Mesh(new PlaneGeometry(SIDE, SIDE).rotateX(-Math.PI / 2), new MeshStandardMaterial({ map, roughness: 1, envMapIntensity: 0.5, emissiveMap: map, emissive: '#fff', emissiveIntensity: 0.22 })); top.position.y = TOP; top.receiveShadow = true;
      const E = SIDE + 0.36, edge = bricks(), body = new Mesh(new BoxGeometry(E, 0.34, E), new MeshStandardMaterial({ map: edge, roughness: 0.8 })); body.position.y = TOP - 0.175; body.castShadow = body.receiveShadow = true; { const uv = body.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) { const flat = i >= 8 && i < 16; uv.setXY(i, uv.getX(i) * 11, uv.getY(i) * (flat ? 44 : 1)); } }
      const R = IN - 0.06, rim = join([-1, 1].flatMap(s => [tint(new RoundedBoxGeometry(IN * 2, 0.17, 0.12, 2, 0.04), '#c9c4b6', at(0, TOP + 0.085, s * R)), tint(new RoundedBoxGeometry(0.12, 0.17, IN * 2, 2, 0.04), '#c9c4b6', at(s * R, TOP + 0.085, 0))]), { roughness: 0.7 });
      const stacks = [0, 1].map(d => { const s = deck(d), g = new Group(); g.add(join(Array.from({ length: 8 }, (_, k) => tint(new BoxGeometry(1.7, 0.028, 1.05), k % 2 ? '#fffaf0' : '#d3cfc2', at(0, 0.045 + k * 0.031, 0, 0, (((k * 7) % 5) - 2) * 0.012))), { roughness: 0.7 })); const t = faced(back(d), paper); t.position.y = 0.3; g.add(t); g.scale.setScalar(0.73); g.position.set(s.x, TOP + ROOF_Y + 0.02, s.z); return g; });
      // What people leave on a pub table: a pint of bitter on a beer mat, a spare mat, and a wet brolly.
      const X = 8.7, Z = -5.2, mat = canvas(256, 256, c => { c.fillStyle = STONE; c.fillRect(0, 0, 256, 256); hexagon(c, 128, 128, 112); c.fillStyle = BRICK; c.fill(); bee(c, 128, 128, 76, BEE, '#15181a', STONE); }), spots = [[X, Z, 0.3], [X - 0.2, Z + 2.5, -0.4]], tops = new Mesh(mergeGeometries(spots.map(([x, z, r]) => new PlaneGeometry(1.44, 1.44).rotateX(-Math.PI / 2).rotateY(r).translate(x, DESK + 0.052, z)))!, new MeshStandardMaterial({ map: mat, roughness: 0.8 })); tops.receiveShadow = true;
      const things = join([...spots.map(([x, z, r]) => tint(new RoundedBoxGeometry(1.5, 0.05, 1.5, 2, 0.02), '#e9e6dc', at(x, DESK + 0.025, z, 0, r))), tint(lathe([0, 0.05, 0.38, 0.05, 0.42, 0.7, 0.53, 1.15, 0.5, 1.45, 0, 1.45]), '#9a4a16', at(X, DESK, Z)), tint(lathe([0, 1.45, 0.5, 1.45, 0.5, 1.6, 0.46, 1.64, 0, 1.65]), '#f7ecd0', at(X, DESK, Z)), tint(new TorusGeometry(0.505, 0.02, 8, 40), '#dfe9ec', at(X, DESK + 1.72, Z, Math.PI / 2)),
        ...[rod(0.27, 2.3, '#20272c', 0, 0, 0, 0.05, 8), rod(0.035, 0.5, STEEL, 0, 2.2), rod(0.03, 0.6, '#7a4b2a', 0, -0.55), tint(new TorusGeometry(0.17, 0.045, 10, 20, Math.PI).rotateZ(Math.PI), '#7a4b2a', at(0.17, -0.55, 0)), tint(new TorusGeometry(0.2, 0.03, 8, 24).rotateX(Math.PI / 2), BEE, at(0, 0.9, 0))].map(g => g.rotateX(-Math.PI / 2 - 0.09).rotateY(-0.22).translate(-8.9, DESK + 0.27, -2.6))], { roughness: 0.3 });
      const bank = words.phrases.bank, sign = plaque(bank[0].toUpperCase() + bank.slice(1), DARK, BEE, true); { const s = seat(-1, 4); sign.position.set(s.x, s.y, s.z - 1.28); sign.scale.setScalar(s.w / 2.9); }
      // Low light from the back left, a little cooler than Classic's: a grey afternoon with the lamps on.
      const sun = new DirectionalLight('#fff6ea', 2.3); sun.position.set(-9.5, 13, -5); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 10, bottom: -10, near: 4, far: 34 }); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.025; sun.shadow.radius = 4; const fill = new DirectionalLight('#a9c8ee', 0.75); fill.position.set(8, 9, 12);
      middle.place.position.y = TOP + 0.03;
      const bars = join(BOARD.flatMap((b, i) => (b.kind === 'street' ? on(i, 0, -CORNER / 2 + 0.19, [tint(new RoundedBoxGeometry(0.96, CURB * 2, 0.36, 2, 0.02), words.groups[b.group].color)]) : [])), { roughness: 0.5 });
      for (const o of [body, top, rim, bars]) o.name = 'board'; middle.place.name = 'city'; tops.name = 'mats'; under.name = 'under'; things.name = 'things'; for (const o of stacks) o.name = 'stack';
      scene.add(floor, desk, under, body, top, middle.place, rim, bars, ...stacks, tops, things, sign, sun, fill, new HemisphereLight('#e6eef4', '#2c2622', 0.6));
    },
    stand: standAt, frame: [[-6.36, 0, -6.36], [6.36, 0, -6.36], [-6.36, 0, 6.36], [6.36, 0, 6.36], [-5, 0.9, -5.7], [5, 0.9, -5.7]], alive: s => middle.alive(s), gait: t => GAITS[t],
    area: i => place(i, 0, 0, i % 10 ? 1 : CORNER, CORNER),
    token(t) {
      const c = words.tokens[t].color, m = join([...PIECES[t](c).map(g => g.rotateY(Math.PI).scale(0.54, 0.54, 0.54).translate(0, 0.06, 0)), rod(0.29, 0.045, DARK, 0, 0, 0, 0.28, 40), rod(0.265, 0.025, c, 0, 0.045, 0, 0.25, 40)]); m.material = new MeshPhysicalMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.05, clearcoat: 0.8, clearcoatRoughness: 0.15 }); const g = new Group(); g.add(m); return g;
    },
    site: (i, k) => place(i, k === 'hotel' ? 0 : (k - 1.5) * 0.234, -CORNER / 2 + 0.19, 0.2, 0.2, TOP + CURB),
    house: model(join(terrace(), { roughness: 0.6 })), hotel: model(join(mill(), { roughness: 0.6 })), marker: model(join(board(), { roughness: 0.4 })), markerAt: i => place(i, 0, CORNER / 2 + 0.085, 0.72, 0.13, TOP - 0.02),
    dice: { make: () => die(0.62, BEE, '#1b1d1f', '#a3281e'), size: 0.62, faces: DIE_FACES, tray: { ...felt, turn: 0 }, gravity: 25, bounce: 0.4 },
    step() {}, stepMs: 400, corners: [[-6.45, 0, -6.4], [6.45, 0, -6.4], [-6.45, 0, 6.4], [6.45, 0, 6.4], [-5, 0.3, -8.9], [5, 0.3, -8.9], [-5, 0, 8.7], [5, 0, 8.7]], angle: [0, 0.86, 1], follow: 14,
    felt, solids: [], deck, seat, plaque, standAt: z => (z < 0 ? -1.28 : -0.83),
    note: { geometry: new BoxGeometry(0.34, 0.02, 0.7), w: 0.34, thick: 0.022, material: v => new MeshStandardMaterial({ roughness: 0.75, map: canvas(128, 256, c => { const ink = '#28343a'; c.fillStyle = NOTE_COLORS[v]; c.fillRect(0, 0, 128, 256); c.strokeStyle = ink; c.lineWidth = 3; c.strokeRect(9, 9, 110, 238); c.globalAlpha = 0.35; for (const r of [52, 43, 34]) { hexagon(c, 64, 128, r); c.stroke(); } c.globalAlpha = 1; c.fillStyle = ink; c.textAlign = 'center'; c.textBaseline = 'middle'; mark(c, String(v), 64, 134, 58, 78); mark(c, String(v), 64, 38, 30, 90); mark(c, String(v), 64, 224, 30, 90); }) }) },
    deed(i) {
      sheet.map ??= canvas(CW * 7, CH * 4, c => list.forEach((k, n) => { c.save(); c.translate((n % 7) * CW, Math.floor(n / 7) * CH); c.scale(CW / 360, CH / 504); drawDeed(c, k, words); c.restore(); }));
      const n = list.indexOf(i), g = new BoxGeometry(1, 0.03, 1.4), uv = g.attributes.uv; for (let k = 0; k < uv.count; k++) { const top = k >= 8 && k < 12, u = top ? uv.getX(k) : 0.02, v = top ? uv.getY(k) : 0.02; uv.setXY(k, ((n % 7) + u) / 7, 1 - (Math.floor(n / 7) + 1 - v) / 4); }
      const m = new Mesh(g, sheet); m.receiveShadow = true; return m;
    },
    card: d => faced(front(d), back(d)),
  };
}
function drawDeed(c: C, i: number, words: Words) {
  const b = BOARD[i], color = b.kind === 'street' ? words.groups[b.group].color : b.kind === 'station' ? words.kinds.stationColor : words.kinds.utilityColor; c.fillStyle = STONE; c.fillRect(0, 0, 360, 504); c.fillStyle = color; c.fillRect(18, 18, 324, 150); if (b.kind === 'station') { c.fillStyle = BEE; c.fillRect(18, 18, 324, 14); c.fillRect(18, 154, 324, 14); } c.strokeStyle = INK; c.lineWidth = 5; c.strokeRect(18, 18, 324, 468); c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
  const lines = words.spaces[i].toUpperCase().split(' '), tall = lines.length > 2 ? 42 : 54; c.fillStyle = '#fff'; c.strokeStyle = '#0008'; lines.forEach((l, k) => { const y = 97 + (k - (lines.length - 1) / 2) * tall; c.font = `700 ${tall - 4}px ${TITLE}`; c.lineWidth = 7; c.strokeText(l, 180, y, 290); c.fillText(l, 180, y, 290); });
  const big = (s: string) => s[0].toUpperCase() + s.slice(1), P = words.phrases, rows: [string, string][] = b.kind === 'street' ? [[P['d-rent'], words.money(b.rent[0])], [`1 ${P.house}`, words.money(b.rent[1])], [big(P.hotel), words.money(b.rent[5])]] : b.kind === 'station' ? [[P['d-rent'], words.money(STATION_RENT[1])], ['× 4', words.money(STATION_RENT[4])]] : [];
  c.fillStyle = INK; rows.forEach(([a, n], k) => { c.font = `600 34px ${TITLE}`; c.textAlign = 'left'; c.fillText(a, 44, 218 + k * 56); c.textAlign = 'right'; c.fillText(n, 316, 218 + k * 56); }); c.textAlign = 'center'; if ('price' in b) mark(c, words.money(b.price), 180, 428, 74, 280);
}
/** Front row and back row, with the bank in the middle at the back. The same places as on Classic's table. */
function seat(i: number, n: number): Place {
  const few = n <= 4, F = 7.5, w = i < 0 ? (few ? 2.6 : 2) : few ? 2.9 : 2.1, list = few ? [[-3.3, F], [-3.3, -F], [3.3, -F], [3.3, F]] : [[-3.4, F], [-4.75, -F], [-2.35, -F], [2.35, -F], [4.75, -F], [3.4, F], [1.1, F], [-1.1, F]], [x, z] = i < 0 ? [0, -F] : list[i]; return { x, y: DESK, z, w, d: 0.7, turn: 0 };
}
/** A name on a street sign, leaning towards the camera. Its first child is the lit face. */
function plaque(name: string, color: string, ink: string, behind: boolean): Mesh {
  const lean = behind ? 1.02 : 0.42, high = behind ? 0.26 : 0.1;
  const base = join([tint(new RoundedBoxGeometry(2.8, 0.12, 0.5, 2, 0.05), '#d9d6cb', at(0, high, 0, lean))], { roughness: 0.5, metalness: 0.1 }), map = canvas(1024, 168, c => { c.fillStyle = color; c.fillRect(0, 0, 1024, 168); c.fillStyle = ink; c.textAlign = 'center'; c.textBaseline = 'middle'; mark(c, name, 512, 92, 118, 940); });
  const face = new Mesh(new PlaneGeometry(2.68, 0.42).rotateX(-Math.PI / 2 + lean), new MeshStandardMaterial({ map, emissiveMap: map, emissive: '#fff', emissiveIntensity: 0.04, roughness: 0.5 })); face.position.copy(new Vector3(0, high, 0)).add(new Vector3(0, Math.cos(lean), Math.sin(lean)).multiplyScalar(0.064)); base.add(face); return base;
}
