import { CylinderGeometry, DirectionalLight, Group, HemisphereLight, Mesh, MeshStandardMaterial, PlaneGeometry, SphereGeometry, TorusGeometry } from 'three';
import type { MakeLook, Place } from '../../../src/client/contract.ts';
import { DIE_FACES, die, join, tint } from '../../../src/client/three/parts.ts';
import { BOARD } from '../../../src/engine/board.ts';
import { colorOf } from '../../../src/client/say.ts';

const R = 6, spot = (i: number, r: number, w: number, d: number, y = 0.12): Place => { const a = (i / 40) * Math.PI * 2 + 0.6; return { x: Math.cos(a) * r, y, z: Math.sin(a) * r, w, d, turn: Math.PI / 2 - a }; };
const make: MakeLook = words => ({
  build(scene) {
    const water = new Mesh(new PlaneGeometry(80, 80).rotateX(-Math.PI / 2), new MeshStandardMaterial({ color: '#1c6d80', roughness: 0.15 })); water.receiveShadow = true;
    const pads = join(BOARD.map((b, i) => { const p = spot(i, R, 1, 1); return tint(new CylinderGeometry(0.43, 0.4, 0.1, 24), 'price' in b ? colorOf(words, i) : '#e9f5d8', g => g.translate(p.x, 0.07, p.z)); }), { roughness: 0.6 });
    const sun = new DirectionalLight('#fff', 2.2); sun.position.set(5, 14, 4); sun.castShadow = true; Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8 }); scene.add(water, pads, sun, new HemisphereLight('#fff', '#1c6d80', 0.6));
  },
  stand: (i, net) => spot(i, net ? R - 1 : R, 0.7, 0.7), area: i => spot(i, R, 0.8, 0.8),
  token(t) { const c = words.tokens[t].color, g = new Group(); g.add(join([tint(new SphereGeometry(0.2, 16, 12), c, x => x.translate(0, 0.16, 0)), ...[-0.1, 0.1].map(x => tint(new SphereGeometry(0.07, 10, 8), '#fff', m => m.translate(x, 0.34, 0.08)))])); return g; },
  site: (i, k) => (k === 'hotel' ? spot(i, R + 0.65, 1, 1) : spot(i + (k - 1.5) * 0.16, R + 0.6, 1, 1)),
  house: { geometry: new SphereGeometry(0.08, 10, 8), material: new MeshStandardMaterial({ color: '#ff9ac1' }) }, hotel: { geometry: new SphereGeometry(0.2, 14, 10), material: new MeshStandardMaterial({ color: '#ffcf3f' }) },
  marker: { geometry: new TorusGeometry(0.44, 0.04, 8, 24).rotateX(Math.PI / 2), material: new MeshStandardMaterial() }, markerAt: i => spot(i, R, 1, 1),
  dice: { make: () => die(0.5, '#dff7d0', '#0d2b30'), size: 0.5, faces: DIE_FACES, tray: { x: 0, y: 0, z: 0, w: 6, d: 4, turn: 0 }, gravity: 20, bounce: 0.6 },
  step(o, a, b, t, h) { o.position.lerpVectors(a, b, t); o.position.y += Math.sin(t * Math.PI) * h; }, stepMs: 260,
  corners: [[-7, 0, 0], [7, 0, 0], [0, 0, -7], [0, 0, 7]], angle: [0, 1, 0.5], follow: 11,
});
export default make;
