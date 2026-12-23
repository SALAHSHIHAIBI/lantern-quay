// Manchester on a pub table: the flat view. The solid table is in solid.ts and shares the print and the shapes.
import { DirectionalLight, Group, HemisphereLight, Mesh, MeshStandardMaterial, PlaneGeometry, type CanvasTexture, type Material } from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { Look, MakeLook, Words } from '../../client/contract.ts';
import { DIE_FACES, canvas, die, join, tint, wood } from '../../client/three/parts.ts';
import { BOARD } from '../../engine/board.ts';
import { BAR, BEE, BRICK, CORNER, SIDE, TOP, place, print } from './print.ts';
import { PIECES, at, mill, terrace } from './shapes.ts';

export const fonts = () => Promise.all(['700 40px Josefin', '600 40px Josefin'].map(f => document.fonts.load(f, 'A£'))).catch(() => {});
export const model = (m: Mesh) => ({ geometry: m.geometry, material: m.material as Material });

const make: MakeLook = async words => {
  await fonts();
  const look: Look = {
    build(scene, sharp) {
      const S = sharp ? 4096 : 2048, map = canvas(S, S, c => print(c, S, words)) as CanvasTexture; map.anisotropy = 16;
      const table = new Mesh(new PlaneGeometry(90, 90).rotateX(-Math.PI / 2), new MeshStandardMaterial({ map: wood('#4f3626', '#1c110a', 6), roughness: 0.5 })); table.position.y = -0.18; table.receiveShadow = true;
      const top = new Mesh(new PlaneGeometry(SIDE, SIDE).rotateX(-Math.PI / 2), new MeshStandardMaterial({ map, roughness: 0.6 })); top.position.y = TOP; top.receiveShadow = true;
      const rim = new Mesh(new RoundedBoxGeometry(SIDE + 0.34, 0.33, SIDE + 0.34, 3, 0.09), new MeshStandardMaterial({ color: BRICK, roughness: 0.6 })); rim.position.y = TOP - 0.17; rim.castShadow = rim.receiveShadow = true;
      const decks = join([0, 1].flatMap(d => Array.from({ length: 5 }, (_, k) => tint(new RoundedBoxGeometry(1.7, 0.05, 1.05, 1, 0.02), k === 4 ? words.decks[d].color : k % 2 ? '#fffaf0' : '#dedbd0', at((d ? 1 : -1) * 3.1, TOP + 0.03 + k * 0.052, 2.9, 0, (((k * 7) % 5) - 2) * 0.012)))), { roughness: 0.6 });
      const sun = new DirectionalLight('#f2f1ec', 2.2); sun.position.set(-7, 15, 6); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 4, far: 32 }); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.02; sun.shadow.radius = 3;
      scene.add(table, rim, top, decks, sun, new HemisphereLight('#dfe9ef', '#3b332c', 0.6));
    },
    stand(i, jail) { if (BOARD[i].kind === 'jail') return jail ? place(i, 0.22, -0.22, 0.95, 0.95) : place(i, 0, 0.58, 1.4, 0.36); return i % 10 ? place(i, 0, 0.16, 0.94, 1.05) : place(i, 0, 0, 1.4, 1.4); },
    area: i => place(i, 0, 0, i % 10 ? 1 : CORNER, CORNER),
    token(t) { const m = join(PIECES[t](words.tokens[t].color), { roughness: 0.35, metalness: 0.1 }); m.geometry.scale(0.6, 0.6, 0.6); const g = new Group(); g.add(m); return g; },
    site: (i, k) => place(i, k === 'hotel' ? 0 : (k - 1.5) * 0.234, -CORNER / 2 + BAR / 2, 0.2, 0.2),
    house: model(join(terrace(), { roughness: 0.6 })), hotel: model(join(mill(), { roughness: 0.6 })),
    marker: { geometry: new RoundedBoxGeometry(0.72, 0.07, 0.13, 2, 0.03), material: new MeshStandardMaterial({ roughness: 0.35 }) }, markerAt: i => place(i, 0, CORNER / 2 + 0.085, 0.72, 0.13, TOP + 0.03),
    dice: { make: () => die(0.62, BEE, '#1b1d1f', '#a3281e'), size: 0.62, faces: DIE_FACES, tray: { x: 0, y: TOP, z: 0.35, w: 6.4, d: 4, turn: 0 }, gravity: 42, bounce: 0.38 },
    step(o, a, b, t, high) { o.position.lerpVectors(a, b, t); o.position.y += Math.sin(t * Math.PI) * 0.45 * high; o.scale.y = t >= 1 ? 1 : 1 + Math.sin(t * Math.PI) * 0.12 - (t > 0.92 || t < 0.08 ? 0.1 : 0); },
    stepMs: 230, corners: [[-6.35, 0, -6.35], [6.35, 0, -6.35], [-6.35, 0, 6.35], [6.35, 0, 6.35]], angle: [0, 1, 0.8], follow: 14,
  };
  return look;
};
export default make;
/** The same design as a solid table, loaded only by screens that show it. */
export const solid = async (words: Words) => (await import('./solid.ts')).solid(words);
/** Its pieces as characters, for choosing one and for the line-up. */
export const cast = async (words: Words) => (await import('./cast.ts')).cast(words);
