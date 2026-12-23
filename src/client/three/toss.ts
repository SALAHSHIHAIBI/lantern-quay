// A dice throw you can follow: from a player's hand, through the air, over the felt. As in dice.ts, real physics decides how
// the dice fall, and the model inside each one is turned so that it lands on the number the engine chose.
import { Quaternion, Vector3 } from 'three';
import type { Box } from '../contract.ts';

export interface Toss { frames: { p: Vector3; q: Quaternion }[][]; fix: Quaternion[]; hits: { t: number; force: number }[]; step: number }
let ready: Promise<typeof import('@dimforge/rapier3d-compat').default> | null = null;
export const physics = () => (ready ??= import('@dimforge/rapier3d-compat').then(async m => { await m.default.init(); return m.default; }));
const STEP = 1 / 120;

/** `felt` is where the dice must come to rest: its top is at `felt.y`. `solids` stand on it. `from` is where each die leaves the hand. */
export async function toss(o: { size: number; faces: Vector3[]; felt: Box; solids: Box[]; from: { p: Vector3; q: Quaternion }[]; want: number[]; gravity: number; rnd?: () => number; /** Thrown by hand: which way, how hard (0 to 1), and how much swirl (-1 to 1). */ how?: { x: number; z: number; power: number; spin: number } }): Promise<Toss> {
  const R = await physics(), { felt, size, faces } = o, h = size / 2, up = new Vector3(0, 1, 0), dice = o.rnd ?? Math.random, rnd = (a: number, b: number) => a + dice() * (b - a);
  let best: Toss | null = null;
  for (let attempt = 0; attempt < 12; attempt++) {
    const world = new R.World({ x: 0, y: -o.gravity, z: 0 }); world.timestep = STEP;
    const block = (b: Box, bounce: number, friction: number) => world.createCollider(R.ColliderDesc.cuboid(b.w / 2, b.h / 2, b.d / 2).setTranslation(b.x, b.y + b.h / 2, b.z).setRestitution(bounce).setFriction(friction));
    block({ x: felt.x, y: felt.y - 2, z: felt.z, w: felt.w + 8, h: 2, d: felt.d + 8 }, 0.42, 0.55);
    for (const s of o.solids) block(s, 0.3, 0.5);
    const walls = [[-1, 0], [1, 0], [0, -1], [0, 1]].map(([x, z]) => ({ x, z, up: false }));
    const bodies = o.from.map(({ p, q }) => {
      // Aim at the middle of the felt, a little off, and give it enough lift to be seen in the air.
      // Thrown by hand, a hard throw flies flat and far, and a gentle one drops short and tumbles on.
      const by = o.how, on = by ? -0.26 + by.power * 0.5 : 0, air = by ? (0.68 - by.power * 0.32) * rnd(0.95, 1.05) : rnd(0.5, 0.6), loose = by ? 0.5 : 1;
      const tx = felt.x + (by ? by.x * on * felt.w * 0.6 : 0) + rnd(-0.12, 0.12) * loose * felt.w, tz = felt.z + (by ? by.z * on * felt.d * 0.8 : 0) + rnd(-0.1, 0.1) * loose * felt.d, w = by ? 7 + by.power * 25 : 0;
      const b = world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(p.x, p.y, p.z).setRotation(q)
        .setLinvel((tx - p.x) / air, (felt.y + h - p.y) / air + (o.gravity * air) / 2, (tz - p.z) / air).setAngvel(by ? { x: by.z * w * rnd(0.8, 1.2) + rnd(-3, 3), y: -by.spin * 30 + rnd(-3, 3), z: -by.x * w * rnd(0.8, 1.2) + rnd(-3, 3) } : { x: rnd(10, 20) * Math.sign(tz - p.z), y: rnd(-9, 9), z: rnd(-16, 16) }).setAngularDamping(0.25).setCcdEnabled(true)), r = size * 0.12;
      world.createCollider(R.ColliderDesc.roundCuboid(h - r, h - r, h - r, r).setRestitution(0.42).setFriction(0.5).setDensity(1), b); return b;
    });
    const frames: Toss['frames'] = o.from.map(() => []), hits: Toss['hits'] = [], before = o.from.map(() => new Vector3()), spread = (b: (typeof bodies)[0], a: 'x' | 'z') => (b.translation()[a] - felt[a]) / ((a === 'x' ? felt.w : felt.d) / 2);
    for (let n = 0, still = 0; n < 720 && still < 24; n++) {
      // The rim lets the dice in, then keeps them there.
      for (const w of walls) if (!w.up && bodies.every(b => (w.x ? spread(b, 'x') * w.x * (felt.w / 2) < felt.w / 2 - h * 1.8 : spread(b, 'z') * w.z * (felt.d / 2) < felt.d / 2 - h * 1.8))) {
        w.up = true; block({ x: felt.x + w.x * (felt.w / 2 + 0.5), y: felt.y - 1, z: felt.z + w.z * (felt.d / 2 + 0.5), w: w.x ? 1 : felt.w + 2, h: 14, d: w.z ? 1 : felt.d + 2 }, 0.35, 0.4);
      }
      world.step(); let moving = false;
      bodies.forEach((b, i) => {
        const p = b.translation(), q = b.rotation(), v = b.linvel(), w = b.angvel(), jolt = Math.hypot(v.x - before[i].x, v.y - before[i].y + o.gravity * STEP, v.z - before[i].z);
        frames[i].push({ p: new Vector3(p.x, p.y, p.z), q: new Quaternion(q.x, q.y, q.z, q.w) });
        if (n && jolt > 1.1 && (!hits.length || n * STEP - hits.at(-1)!.t > 0.045)) hits.push({ t: n * STEP, force: Math.min(1, jolt / 12) });
        before[i].set(v.x, v.y, v.z); if (Math.hypot(v.x, v.y, v.z) + Math.hypot(w.x, w.y, w.z) > 0.06) moving = true;
      });
      still = moving ? 0 : still + 1;
    }
    world.free();
    let good = true;
    const fix = o.want.map((n, i) => {
      const { p, q } = frames[i].at(-1)!; let face = faces[0], top = -2;
      for (const f of faces) { const y = f.clone().applyQuaternion(q).dot(up); if (y > top) { top = y; face = f; } }
      if (top < 0.995 || Math.abs(p.y - felt.y - h) > size * 0.1 || Math.abs(p.x - felt.x) > felt.w / 2 || Math.abs(p.z - felt.z) > felt.d / 2) good = false;
      return new Quaternion().setFromUnitVectors(faces[n - 1], face);
    });
    best = { frames, fix, hits, step: STEP }; if (good) return best;
  }
  return best!;
}
