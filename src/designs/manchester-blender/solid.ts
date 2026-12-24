// The solid table of the Blender look: the first Manchester's board and rules of place, with models on it, round it and in the middle of it.
import { Group, Mesh, RepeatWrapping, SRGBColorSpace, TextureLoader, type Material, type MeshStandardMaterial, type Object3D } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Rise, SolidLook, Words } from '../../client/contract.ts';
import { join } from '../../client/three/parts.ts';
import { DARK, rod } from '../manchester/shapes.ts';
import { solid as first } from '../manchester/solid.ts';
import { Puppet, load, parts } from './models.ts';
import brick from './models/brick.webp';
import { MOVES } from './moves.ts';
import { pick, town } from './town.ts';

const DESK = -0.18;
export async function solid(words: Words): Promise<SolidLook> {
  const made = Promise.all(MOVES.map(m => load(m.model))), [street, mill, edge] = await Promise.all([parts('street', 0.1), parts('mill', 0.1), new TextureLoader().loadAsync(brick)]), place = await town(street), [look, bodies] = await Promise.all([first(words, place), made]);
  const live = new Map<Object3D, { p: Puppet; token: number; busy: number }>(), board = new Group(), riders: Object3D[] = [], { middle } = look; let time = 0;
  const order = mill.list.map(x => x.name), late = (n: string) => ({ yard: 0, floor: 0.05, tower: 0.16, cornice: 0.42, roof: 0.5, dome: 0.56, stack: 0.5 })[n.replace(/\d/g, '')]! + +(n.match(/\d/)?.[0] ?? 0) * 0.095;
  const hotel: Rise = { material: mill.material, ms: 3200, parts: mill.list.map((x, i) => { const at = late(x.name), side = x.name.startsWith('tower') ? 1 : x.name.startsWith('stack') ? -1 : 0; return { geometry: x.geometry, at, land: at + 0.13, from: side ? [side * 0.5, 1.1, 0] : [0, 1.5, order[i].startsWith('floor') && i % 2 ? 0.25 : 0] }; }) };
  const house: Rise = { material: street.material, ms: 1500, parts: [['house-walls', 0, 1.3, 0], ['house-roof', 0.3, 1.4, 0.15], ['house-stack', 0.58, 1.2, 0]].map(([n, at, y, z]) => ({ geometry: pick(street.list, n as string, 5), at: at as number, land: (at as number) + 0.24, from: [0, y as number, z as number] })) };
  return {
    ...look,
    async build(scene, sharp) {
      const here = new Group(); await look.build(here as unknown as typeof scene, sharp);
      for (const o of [...here.children]) if (o.name === 'board' || o.name === 'city') board.add(o); else if (o.name === 'stack') riders.push(o); else if (o.name === 'things') here.remove(o); else if (o.name === 'under') { const m = (o as Mesh).material as Material, dark = m.opacity; o.onBeforeRender = () => { m.opacity = dark * Math.max(0, 1 - board.position.y / 2); }; } // it goes when the board is in the air
      // The edge of the board is a wall of real bricks.
      edge.wrapS = edge.wrapT = RepeatWrapping; edge.colorSpace = SRGBColorSpace; edge.anisotropy = 8; const wall = board.children.find(o => ((o as Mesh).geometry?.type) === 'BoxGeometry') as Mesh, uv = wall.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.91, uv.getY(i) * (i >= 8 && i < 16 ? 10 / 44 : 0.25)); (wall.material as MeshStandardMaterial).map = edge;
      const put = (n: string, x: number, size: number, turn: number, at: [number, number, number]) => pick(street.list, n, -x, size).rotateY(turn).translate(...at), left = new Mesh(mergeGeometries([put('pint', 3.6, 3, 0.4, [8.7, DESK + 0.05, -5.2]), put('brolly', 6.8, 3, -1.25, [-8.9, DESK, -2.9]), put('crisps', 5, 3, 0.5, [8.9, DESK, 0.6])])!, street.material); left.castShadow = left.receiveShadow = true;
      scene.add(...here.children, board, left);
    },
    token(t) {
      const m = MOVES[t], p = new Puppet(bodies[t]), g = new Group(), stand = join([rod(0.29, 0.045, DARK, 0, 0, 0, 0.28, 40), rod(0.265, 0.025, words.tokens[t].color, 0, 0.045, 0, 0.25, 40)]); stand.castShadow = false;
      p.o.scale.setScalar(m.size); p.o.rotation.y = Math.PI; p.o.position.y = 0.07; g.add(p.o, stand); live.set(g, { p, token: t, busy: 0 }); m.move(p, 0); return g;
    },
    gait: t => (g, o) => { const x = o && live.get(o); if (x) { x.busy = time + 0.2; MOVES[t].move(x.p, time, g); } return { y: 0, roll: g.bend * 0.12 }; },
    alive(s) { time += s; middle.alive(s); for (const [o, x] of live) if (!o.parent) live.delete(o); else if (x.busy < time) MOVES[x.token].move(x.p, time); },
    house: { geometry: pick(street.list, 'house', 5), material: street.material }, hotel: { geometry: mergeGeometries(mill.list.map(x => x.geometry))!, material: mill.material }, rise: h => (h ? hotel : house),
    apart: { board, riders, ...place.apart, life(k) { middle.rest.visible = k > 0.01; middle.rest.scale.y = Math.max(0.01, k); } },
  };
}
