// Fetches the models that the scripts in art/ make. Each is fetched once, and copies share its shapes and pictures.
import { BufferAttribute, Bone, Quaternion, Vector3, type BufferGeometry, type Material, type Mesh, type Object3D } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import barm from './models/barm.glb';
import bee from './models/bee.glb';
import brew from './models/brew.glb';
import city from './models/city.glb';
import goose from './models/goose.glb';
import hat from './models/hat.glb';
import mill from './models/mill.glb';
import record from './models/record.glb';
import street from './models/street.glb';
import tram from './models/tram.glb';
import trolley from './models/trolley.glb';

const FILES = { barm, bee, brew, city, goose, hat, mill, record, street, tram, trolley }, got = new Map<string, Promise<Object3D>>(), loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
export type Name = keyof typeof FILES;
export const load = (n: Name) => got.get(n) ?? got.set(n, loader.loadAsync(FILES[n]).then(g => { g.scene.traverse(o => { const m = o as Mesh; if (m.isMesh) { m.castShadow = m.receiveShadow = true; m.frustumCulled = false; } }); g.scene.updateMatrixWorld(true); return g.scene; }).catch(e => { got.delete(n); throw e; /* so the next try asks again */ })).get(n)!;

/** A creature with bones. `turn` bends a bone about the creature's own axes (x ahead, y up, z to its right), whatever way the bone was made. */
export class Puppet {
  readonly o: Object3D; private rest = new Map<string, { b: Object3D; local: Quaternion; model: Quaternion; at: Vector3 }>(); private q = new Quaternion(); private r = new Quaternion(); private v = new Vector3();
  constructor(from: Object3D) { this.o = clone(from); this.o.updateMatrixWorld(true); this.o.traverse(b => { if ((b as Bone).isBone) this.rest.set(b.name, { b, local: b.quaternion.clone(), model: b.getWorldQuaternion(new Quaternion()), at: b.position.clone() }); }); }
  /** Everything as it was made. */ still() { for (const x of this.rest.values()) { x.b.quaternion.copy(x.local); x.b.position.copy(x.at); } }
  turn(name: string, x: number, y: number, z: number) {
    const r = this.rest.get(name)!; this.r.identity(); for (const [a, ax] of [[y, Y], [z, Z], [x, X]] as const) if (a) this.r.multiply(this.q.setFromAxisAngle(ax, a));
    r.b.quaternion.copy(r.local).multiply(this.q.copy(r.model).invert()).multiply(this.r).multiply(r.model);
  }
  /** Moves a bone, along the creature's axes. */
  shift(name: string, x: number, y: number, z: number) { const r = this.rest.get(name)!, up = this.rest.get(r.b.parent?.name ?? ''); this.v.set(x, y, z); if (up) this.v.applyQuaternion(this.q.copy(up.model).invert()); r.b.position.copy(r.at).add(this.v); }
}
const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1);

export interface Part { name: string; geometry: BufferGeometry; material: Material }
/** The parts of a building by name, in their places and at the size they have on the board. */
export async function parts(n: Name, size: number): Promise<{ list: Part[]; material: Material }> {
  const list: Part[] = []; (await load(n)).traverse(o => { const m = o as Mesh; if (m.isMesh) list.push({ name: m.name, material: m.material as Material, geometry: plain(m).applyMatrix4(m.matrixWorld).scale(size, size, size) }); }); return { list, material: list[0].material };
}
/** Compressed shapes hold small whole numbers. This gives ordinary ones, which can be moved and joined. */
function plain(m: Mesh): BufferGeometry { const g = m.geometry.clone(); for (const [k, a] of Object.entries(g.attributes)) { const n = a.itemSize, f = new Float32Array(a.count * n); for (let i = 0; i < a.count; i++) for (let c = 0; c < n; c++) f[i * n + c] = a.getComponent(i, c); g.setAttribute(k, new BufferAttribute(f, n)); } return g; }
