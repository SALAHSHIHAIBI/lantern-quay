// The solid table of the Blender look: the first Manchester, with whatever has been modelled so far in the place of its own shapes.
import { Group, type Object3D } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { SolidLook, Words } from '../../client/contract.ts';
import { join } from '../../client/three/parts.ts';
import { DARK, rod } from '../manchester/shapes.ts';
import { solid as first } from '../manchester/solid.ts';
import { goose } from './goose.ts';
import { Puppet, load, parts } from './models.ts';

const GOOSE = 5;
export async function solid(words: Words): Promise<SolidLook> {
  const [look, bird, mill] = await Promise.all([first(words), load('goose'), parts('mill', 0.1)]), live = new Map<Object3D, { p: Puppet; busy: number }>(); let time = 0;
  const order = mill.list.map(x => x.name), late = (n: string) => ({ yard: 0, floor: 0.05, tower: 0.16, cornice: 0.42, roof: 0.5, dome: 0.56, stack: 0.5 })[n.replace(/\d/g, '')]! + +(n.match(/\d/)?.[0] ?? 0) * 0.095;
  return {
    ...look,
    token(t) {
      if (t !== GOOSE) return look.token(t); const p = new Puppet(bird), g = new Group(), c = words.tokens[t].color, stand = join([rod(0.29, 0.045, DARK, 0, 0, 0, 0.28, 40), rod(0.265, 0.025, c, 0, 0.045, 0, 0.25, 40)]); stand.castShadow = false;
      p.o.scale.setScalar(0.54); p.o.rotation.y = Math.PI; p.o.position.y = 0.07; g.add(p.o, stand); live.set(g, { p, busy: 0 }); goose(p, 0); return g;
    },
    gait: t => (t === GOOSE ? (g, o) => { const x = o && live.get(o); if (x) { x.busy = time + 0.2; goose(x.p, time, g); } return { y: 0, roll: g.bend * 0.12 }; } : look.gait!(t)),
    alive(s) { time += s; look.alive?.(s); for (const [o, x] of live) if (!o.parent) live.delete(o); else if (x.busy < time) goose(x.p, time); },
    hotel: { geometry: mergeGeometries(mill.list.map(x => x.geometry))!, material: mill.material },
    rise: hotel => (hotel ? { material: mill.material, ms: 3200, parts: mill.list.map((x, i) => { const at = late(x.name), side = x.name.startsWith('tower') ? 1 : x.name.startsWith('stack') ? -1 : 0; return { geometry: x.geometry, at, land: at + 0.13, from: side ? [side * 0.5, 1.1, 0] : [0, 1.5, order[i].startsWith('floor') && i % 2 ? 0.25 : 0] }; }) } : null),
  };
}
