// The Blender city as the game wants it: one thing to draw while it stands, and sixty that fly when it comes apart.
import { Bone, BufferAttribute, Group, Matrix4, Mesh, Skeleton, SkinnedMesh, Vector3, type BufferGeometry, type Color, type MeshStandardMaterial } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Apart } from '../../client/contract.ts';
import type { Models, Vehicle } from '../manchester/city.ts';
import { parts, type Part } from './models.ts';

const LANE: Record<Vehicle, number> = { tram: -4, car: -3, bus: -2, police: -1, train: 0, barge: 1, ferry: 2 }; // where art/street.py keeps each
export interface Town extends Models { apart: Pick<Apart, 'parts' | 'put' | 'open'> }

export async function town(street: Awaited<ReturnType<typeof parts>>): Promise<Town> {
  const { list, material } = await parts('city', 0.1), all = list.filter(x => x.name !== 'ground'), shade = (list.find(x => x.name === 'ground')!.material as MeshStandardMaterial).map!.image as CanvasImageSource;
  const cast = <T extends Mesh>(m: T) => { m.castShadow = m.receiveShadow = true; m.frustumCulled = false; return m; }, group = new Group(), rest = all.filter(x => x.name !== 'party'), one = cast(new Mesh(mergeGeometries(rest.map(x => x.geometry))!, material));
  const lamp = (material as MeshStandardMaterial).clone(), club = cast(new Mesh(all.find(x => x.name === 'party')!.geometry, lamp)); group.add(one, club);
  // While it is apart, every building has a bone of its own, so that all of them are still drawn at once.
  const bones = all.map(() => new Bone()), loose = cast(new SkinnedMesh(mergeGeometries(all.map((x, i) => { const g = x.geometry.clone(), n = g.attributes.position.count; g.setAttribute('skinIndex', new BufferAttribute(new Uint16Array(n * 4).fill(i), 4)); g.setAttribute('skinWeight', new BufferAttribute(new Float32Array(n * 4).map((_, j) => +(j % 4 === 0)), 4)); return g; }))!, material));
  loose.bindMode = 'detached'; loose.bind(new Skeleton(bones, bones.map(() => new Matrix4())), new Matrix4()); loose.visible = false; group.add(loose);
  const size = new Vector3(), mid = new Vector3(), box = (g: BufferGeometry) => { g.computeBoundingBox(); g.boundingBox!.getSize(size); g.boundingBox!.getCenter(mid); return { at: [mid.x, 0, mid.z] as [number, number, number], r: Math.max(size.x, size.z) / 2, h: size.y }; };
  const fleet = Object.fromEntries((Object.keys(LANE) as Vehicle[]).map(k => [k, pick(street.list, k, -LANE[k])])), paint = (street.material as MeshStandardMaterial).clone(); paint.vertexColors = true;
  return {
    town: group, shade, fleet, paint, party(jump: number, c: Color) { club.scale.y = 1 + jump * 0.05; lamp.emissive.copy(c).multiplyScalar(1.5); },
    apart: { parts: all.map(x => box(x.geometry)), put(i, m) { bones[i].matrixWorld.copy(m); }, open(on) { loose.visible = on; one.visible = club.visible = !on; } },
  };
}
/** One thing out of the street model, brought to the middle. */
export const pick = (list: Part[], name: string, x = 0, size = 1) => { const g = list.filter(p => p.name.startsWith(name)).map(p => p.geometry); return (g.length > 1 ? mergeGeometries(g)! : g[0].clone()).translate(x, 0, 0).scale(size, size, size); };
