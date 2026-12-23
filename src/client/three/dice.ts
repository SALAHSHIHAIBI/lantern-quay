// Throws real dice in a physics world, then turns each one so that it lands on the number the engine chose.
import { Quaternion, Vector3 } from 'three';
import type { Look } from '../contract.ts';

export interface Throw { frames: { p: Vector3; q: Quaternion }[][]; fix: Quaternion[]; hits: number[]; step: number }
let ready: Promise<typeof import('@dimforge/rapier3d-compat').default> | null = null;
const physics = () => (ready ??= import('@dimforge/rapier3d-compat').then(async m => { await m.default.init(); return m.default; }));
export const warmDice = () => { void physics().catch(() => {}); };
const STEP = 1 / 120;

/** `how`: thrown by hand this way, this hard (0 to 1) and with this much swirl (-1 to 1). */
export async function throwDice(dice: Look['dice'], want: number[], how?: { x: number; z: number; power: number; spin: number }): Promise<Throw> {
  const R = await physics(), { tray, size, faces } = dice, h = size / 2, up = new Vector3(0, 1, 0), rnd = (a: number, b: number) => a + Math.random() * (b - a);
  for (let attempt = 0; ; attempt++) {
    const world = new R.World({ x: 0, y: -dice.gravity, z: 0 }); world.timestep = STEP;
    const wall = (x: number, y: number, z: number, hx: number, hy: number, hz: number) => world.createCollider(R.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z).setRestitution(dice.bounce).setFriction(0.6));
    wall(tray.x, tray.y - 1, tray.z, tray.w, 1, tray.d);
    for (const s of [-1, 1]) { wall(tray.x + s * (tray.w / 2 + 0.5), tray.y + 5, tray.z, 0.5, 6, tray.d); wall(tray.x, tray.y + 5, tray.z + s * (tray.d / 2 + 0.5), tray.w, 6, 0.5); }
    const side = Math.random() < 0.5 ? -1 : 1, r = size * 0.12, push = how ? tray.w * (0.9 + how.power * 2.4) : 0;
    // Thrown by hand, they come from the side they are thrown away from.
    const start = (i: number): [number, number, number] => how ? [tray.x - how.x * (tray.w / 2 - size * 1.3) - how.z * (i - 0.5) * size * 1.5, tray.y + size * 2.4 + i * size * 0.4, tray.z - how.z * (tray.d / 2 - size * 1.3) + how.x * (i - 0.5) * size * 1.5] : [tray.x + side * (tray.w / 2 - size), tray.y + size * 3 + i * size * 1.6, tray.z + tray.d / 2 - size * (1.2 + i * 1.5)];
    const bodies = want.map((_, i) => {
      const q = new Quaternion().random(), b = world.createRigidBody(R.RigidBodyDesc.dynamic()
        .setTranslation(...start(i)).setRotation(q)
        .setLinvel(...(how ? [how.x * push + rnd(-1, 1), -size * 2, how.z * push + rnd(-1, 1)] as const : [-side * tray.w * rnd(1.5, 2.2), -size * 3, -tray.d * rnd(0.6, 1.3)] as const)).setAngvel(how ? { x: how.z * (6 + how.power * 26) + rnd(-3, 3), y: -how.spin * 28 + rnd(-3, 3), z: -how.x * (6 + how.power * 26) + rnd(-3, 3) } : { x: rnd(-22, 22), y: rnd(-12, 12), z: rnd(-22, 22) }).setCcdEnabled(true));
      world.createCollider(R.ColliderDesc.roundCuboid(h - r, h - r, h - r, r).setRestitution(dice.bounce).setFriction(0.5).setDensity(1), b);
      return b;
    });
    const frames: Throw['frames'] = want.map(() => []), hits: number[] = [], speed = want.map(() => 0);
    for (let n = 0, still = 0; n < 480 && still < 12; n++) {
      world.step(); let moving = false;
      bodies.forEach((b, i) => {
        const p = b.translation(), q = b.rotation(), v = b.linvel(), w = b.angvel();
        frames[i].push({ p: new Vector3(p.x, p.y, p.z), q: new Quaternion(q.x, q.y, q.z, q.w) });
        if (v.y - speed[i] > size * 3 && (!hits.length || n * STEP - hits.at(-1)! > 0.05)) hits.push(n * STEP);
        speed[i] = v.y; if (Math.hypot(v.x, v.y, v.z) + Math.hypot(w.x, w.y, w.z) > 0.08) moving = true;
      });
      still = moving ? 0 : still + 1;
    }
    world.free();
    // Turning the model by a quarter or half turn swaps its numbers without changing how it fell.
    let flat = true;
    const fix = want.map((n, i) => {
      const q = frames[i].at(-1)!.q; let best = faces[0], top = -2;
      for (const f of faces) { const y = f.clone().applyQuaternion(q).dot(up); if (y > top) { top = y; best = f; } }
      if (top < 0.995) flat = false;
      return new Quaternion().setFromUnitVectors(faces[n - 1], best);
    });
    if (flat || attempt > 8) return { frames, fix, hits, step: STEP };
  }
}
