// Classic's pieces as the characters they are: a line-up wall, a name board to hold, and something each one does when tapped.
import { BoxGeometry, Group, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, PlaneGeometry, type Object3D } from 'three';
import type { CastLook, Words } from '../../client/contract.ts';
import { canvas, join } from '../../client/three/parts.ts';
import { PIECES } from './scene.ts';

const TITLE = 'Josefin, sans-serif', bump = (t: number) => Math.sin(Math.PI * t), soft = (t: number) => t * t * (3 - 2 * t);
/** `m` is at rest at 0 and at 1. Pieces look to the right, along x. */
const TRICKS: ((m: Object3D, t: number) => void)[] = [
  (m, t) => { const go = Math.max(0, t * 2 - 1); m.position.x = t < 0.5 ? Math.sin(t * 150) * 0.018 - t * 0.2 : -0.1 + bump(go) * 0.5 + go * 0.1; m.rotation.z = go ? bump(go) * 0.42 : Math.sin(t * 120) * 0.012; m.position.y = bump(go) * 0.12; }, // revs, then a wheelie
  (m, t) => { m.rotation.z = Math.sin(t * 6 * Math.PI) * 0.34 * (1 - t); m.position.y = Math.abs(Math.sin(t * 3 * Math.PI)) * 0.14 * (1 - t); }, // heavy weather
  (m, t) => { m.position.y = bump(t) * 0.75; m.rotation.x = soft(t) * 2 * Math.PI; }, // tipped, a long way
  (m, t) => { m.rotation.z = -bump(t) * 0.6; m.position.y = bump(t) * 0.3; }, // pours
  (m, t) => { m.rotation.z = Math.sin(t * 9 * Math.PI) * 0.42 * (1 - t); }, // rings
  (m, t) => { const h = Math.abs(Math.sin(t * 3 * Math.PI)); m.position.y = h * 0.28; m.rotation.x = Math.sin(t * 6 * Math.PI) * 0.16; m.scale.set(1, 0.86 + h * 0.2 + (t <= 0 || t >= 1 ? 0.14 : 0), 1); }, // hops
  (m, t) => { m.position.y = bump(t) * 0.42; m.rotation.y = soft(t) * 4 * Math.PI; }, // looks good from every side
  (m, t) => { m.position.y = bump(t) * 0.5; m.rotation.y = soft(t) * 6 * Math.PI; }, // takes off
];
const PUFFS: CastLook['puffs'] = [{ color: '#8d9296', at: [-0.6, 0.25, 0] }, { color: '#8fd0ec', at: [0.4, 0.1, 0] }, { color: '#f2b51d', at: [0, 0.4, 0] }, { color: '#ffffff', at: [0.5, 0.7, 0] }, { color: '#f2b51d', at: [0, 0.6, 0] }, { color: '#ffffff', at: [-0.4, 0.5, 0] }, { color: '#ffd65a', at: [0, 0.7, 0] }, { color: '#8fd0ec', at: [0, 1, 0] }];

export async function cast(words: Words): Promise<CastLook> {
  await Promise.all(['700 40px Josefin', '600 40px Josefin'].map(f => document.fonts.load(f, 'A'))).catch(() => {});
  return {
    piece(i) { const m = join(PIECES[i](words.tokens[i].color)), g = new Group(); m.material = new MeshPhysicalMaterial({ vertexColors: true, roughness: 0.28, metalness: 0.15, clearcoat: 1, clearcoatRoughness: 0.1 }); g.add(m); return g; },
    trick(o, i, t) { const m = o.children[0]; if (t <= 0 || t >= 1) { m.position.set(0, 0, 0); m.rotation.set(0, 0, 0); m.scale.set(1, 1, 1); } else TRICKS[i](m, t); },
    puffs: PUFFS,
    wall() {
      const map = canvas(2048, 512, c => {
        c.fillStyle = '#d9d2bd'; c.fillRect(0, 0, 2048, 512); const g = c.createLinearGradient(0, 0, 0, 512); g.addColorStop(0, '#0003'); g.addColorStop(0.4, '#0000'); g.addColorStop(1, '#0002'); c.fillStyle = g; c.fillRect(0, 0, 2048, 512);
        for (let k = 0; k <= 16; k++) { const y = 496 - k * 30, long = k % 2 === 0; c.fillStyle = long ? '#2b3034' : '#2b303466'; c.fillRect(0, y, 2048, long ? 4 : 2); if (long && k && k < 16) { c.font = `700 24px ${TITLE}`; for (const x of [24, 520, 1016, 1512, 1990]) c.fillText(`${k / 2}`, x, y - 6); } }
      });
      const g = new Group(), wall = new Mesh(new PlaneGeometry(24, 6), new MeshStandardMaterial({ map, roughness: 0.95 })), floor = new Mesh(new PlaneGeometry(24, 24), new MeshStandardMaterial({ color: '#5b5348', roughness: 0.9 }));
      wall.position.set(0, 3, -1.1); wall.receiveShadow = true; floor.rotation.x = -Math.PI / 2; floor.position.z = 10.9; floor.receiveShadow = true; g.add(wall, floor); return g;
    },
    board(n, name, alias, color) {
      const map = canvas(512, 256, c => {
        c.fillStyle = '#16191b'; c.fillRect(0, 0, 512, 256); c.strokeStyle = color; c.lineWidth = 14; c.strokeRect(7, 7, 498, 242); c.textAlign = 'center'; c.fillStyle = '#fffaf0';
        const fit = (text: string, size: number, y: number, weight = 700) => { do c.font = `${weight} ${size}px ${TITLE}`; while (c.measureText(text).width > 456 && (size -= 3) > 14); c.fillText(text, 256, y); };
        c.globalAlpha = 0.65; fit(`No. ${String(n * 7919 % 9000 + 1000)}`, 34, 58, 600); c.globalAlpha = 1; fit(name, 82, 140); c.globalAlpha = 0.85; fit(alias, 40, 206, 600);
      });
      const face = new MeshStandardMaterial({ map, roughness: 0.6 }), edge = new MeshStandardMaterial({ color: '#16191b' }), m = new Mesh(new BoxGeometry(1.36, 0.68, 0.05), [edge, edge, edge, edge, face, edge]); m.castShadow = true; return m;
    },
  };
}
