// Manchester's pieces as the characters they are: a painted brick wall to stand against, a board to hold with where they were nicked, and something each one does when tapped.
import { BoxGeometry, Group, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, PlaneGeometry, RepeatWrapping, type Object3D } from 'three';
import type { CastLook, Words } from '../../client/contract.ts';
import { canvas, join } from '../../client/three/parts.ts';
import { fonts } from './scene.ts';
import { PIECES } from './shapes.ts';

const TITLE = 'Josefin, sans-serif', bump = (t: number) => Math.sin(Math.PI * t), soft = (t: number) => t * t * (3 - 2 * t);
/** `m` is at rest at 0 and at 1. Pieces look to the right, along x. */
const TRICKS: ((m: Object3D, t: number) => void)[] = [
  (m, t) => { const a = soft(t) * 2 * Math.PI; m.position.set(Math.sin(a) * 0.32, bump(t) * 0.55 + Math.sin(t * 90) * 0.02 * bump(t), 0); m.rotation.set(Math.sin(t * 110) * 0.09 * bump(t), 0, Math.cos(a) * 0.3 * bump(t)); }, // up, round and home again
  (m, t) => { m.position.x = t < 0.6 ? bump(t / 0.6) * 0.34 : -bump((t - 0.6) / 0.4) * 0.07; m.rotation.x = Math.sin(t * 8 * Math.PI) * 0.05 * (1 - t); m.rotation.z = t < 0.6 ? 0 : bump((t - 0.6) / 0.4) * 0.07; }, // pulls off, then stops for no reason
  (m, t) => { m.position.y = bump(t) * 0.7; m.rotation.y = soft(t) * 4 * Math.PI; m.rotation.z = bump(t) * 0.35; }, // thrown up at the good bit of the song
  (m, t) => { m.rotation.z = -bump(t) * 0.55 + Math.sin(t * 8 * Math.PI) * 0.07 * (1 - t); m.position.y = bump(t) * 0.28; }, // a sip
  (m, t) => { const s = Math.sin(t * 5 * Math.PI) * 0.26 * (1 - t); m.scale.set(1 + s * 0.5, 1 - s, 1 + s * 0.5); }, // squashed flat, the right way to eat it
  (m, t) => { const go = t < 0.25 ? -soft(t / 0.25) * 0.14 : t < 0.42 ? -0.14 + soft((t - 0.25) / 0.17) * 0.52 : 0.38 * (1 - soft((t - 0.42) / 0.58)); m.position.x = go; m.rotation.z = -go * 0.75; m.rotation.x = t > 0.42 ? Math.sin((t - 0.42) * 40) * 0.08 * (1 - t) : 0; }, // backs up, then goes for you
  (m, t) => { m.position.x = bump(t) * 0.3; m.rotation.y = Math.sin(t * 2 * Math.PI) * 0.75; m.rotation.x = Math.sin(t * 100) * 0.035 * bump(t); }, // one wheel wants to go left
  (m, t) => { const back = t < 0.35 ? -soft(t / 0.35) * 0.7 : -0.7 + soft((t - 0.35) / 0.65) * (0.7 + 2 * Math.PI); m.rotation.y = back; m.position.y = bump(t) * 0.24; }, // scratched back, then a full turn
];
const PUFFS: CastLook['puffs'] = [{ color: '#f2b61b', at: [-0.5, 0.4, 0] }, { color: '#8fd0ec', at: [0, 0.95, 0] }, { color: '#c4632a', at: [0, 0.5, 0] }, { color: '#ffffff', at: [0, 0.9, 0] }, { color: '#f2c64e', at: [0, 0.4, 0] }, { color: '#ffffff', at: [0.7, 1, 0] }, { color: '#6fa3bd', at: [0, 0.2, 0] }, { color: '#b58ad6', at: [0, 0.4, 0] }];
const NICKED = ['M1', 'M15', 'M19', 'M9', 'M18', 'M3', 'M4', 'M2'];

export async function cast(words: Words): Promise<CastLook> {
  await fonts();
  return {
    piece(i) { const m = join(PIECES[i](words.tokens[i].color)), g = new Group(); m.material = new MeshPhysicalMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.12, clearcoat: 0.9, clearcoatRoughness: 0.15 }); g.add(m); return g; },
    trick(o, i, t) { const m = o.children[0]; m.position.set(0, 0, 0); m.rotation.set(0, 0, 0); m.scale.set(1, 1, 1); if (t > 0 && t < 1) TRICKS[i](m, t); },
    puffs: PUFFS,
    wall() {
      const map = canvas(2048, 512, c => { // brick below, painted cream above, with the height lines over both
        c.fillStyle = '#c3bba5'; c.fillRect(0, 0, 2048, 512); c.fillStyle = '#7d3222'; c.fillRect(0, 358, 2048, 154);
        for (let r = 0; r < 33; r++) for (let k = -1; k < 43; k++) { const h = (r * 37 + k * 61 + r * k * 13) % 7, up = r < 23; c.fillStyle = up ? ['#e3dcc8', '#ded6c1', '#e6e0ce', '#dbd3bd', '#e1dac6', '#e4ddca', '#d8d0ba'][(h + 7) % 7] : ['#a3452f', '#96402c', '#ad4d35', '#8e3a28', '#a84a33', '#9c422d', '#b0523a'][(h + 7) % 7]; c.fillRect(k * 48 + (r % 2) * 24, r * 15.6, 46, 13.6); }
        c.fillStyle = '#1f2428'; c.fillRect(0, 355, 2048, 7);
        for (let k = 0; k <= 16; k++) { const y = 496 - k * 30, long = k % 2 === 0; c.fillStyle = long ? '#1f2428cc' : '#1f242855'; c.fillRect(0, y, 2048, long ? 4 : 2); if (long && k && k < 16) { c.font = `700 24px ${TITLE}`; c.fillStyle = y > 385 ? '#fff4dc' : '#1f2428'; for (const x of [24, 520, 1016, 1512, 1990]) c.fillText(`${k / 2}`, x, y - 6); } }
      });
      const setts = canvas(1024, 256, c => { c.fillStyle = '#22282c'; c.fillRect(0, 0, 1024, 256); for (let r = 0; r < 12; r++) for (let k = -1; k < 32; k++) { const v = 66 + ((r * 31 + k * 47 + r * k * 11) % 9 + 9) % 9 * 4; c.fillStyle = `rgb(${v},${v + 7},${v + 12})`; c.fillRect(k * 33 + (r % 2) * 16, r * 21.4, 30, 18.6); } });
      setts.wrapT = RepeatWrapping; setts.repeat.y = 4; // the floor reaches past the camera
      const g = new Group(), wall = new Mesh(new PlaneGeometry(24, 6), new MeshStandardMaterial({ map, roughness: 0.8 })), floor = new Mesh(new PlaneGeometry(24, 24), new MeshStandardMaterial({ map: setts, roughness: 0.35 }));
      wall.position.set(0, 3, -1.1); wall.receiveShadow = true; floor.rotation.x = -Math.PI / 2; floor.position.z = 10.9; floor.receiveShadow = true; g.add(wall, floor); return g;
    },
    board(n, name, alias, color) {
      const map = canvas(512, 256, c => {
        c.fillStyle = '#1f2428'; c.fillRect(0, 0, 512, 256); c.strokeStyle = color; c.lineWidth = 14; c.strokeRect(7, 7, 498, 242); c.textAlign = 'center';
        const fit = (text: string, size: number, y: number, weight = 700) => { do c.font = `${weight} ${size}px ${TITLE}`; while (c.measureText(text).width > 456 && (size -= 3) > 14); c.fillText(text, 256, y); };
        c.fillStyle = '#f2b61b'; fit(`Nicked in ${NICKED[(n - 1) % 8]}`, 34, 58, 600); c.fillStyle = '#fff4dc'; fit(name, 82, 140); c.globalAlpha = 0.85; fit(alias, 40, 206, 600);
      });
      const face = new MeshStandardMaterial({ map, roughness: 0.6 }), edge = new MeshStandardMaterial({ color: '#1f2428' }), m = new Mesh(new BoxGeometry(1.36, 0.68, 0.05), [edge, edge, edge, edge, face, edge]); m.castShadow = true; return m;
    },
  };
}
