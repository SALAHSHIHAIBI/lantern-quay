// How a piece travels: one unbroken line through every space on the way, and a way of moving along it.
import { CatmullRomCurve3, MathUtils, Vector3, type Object3D } from 'three';

/** Where a piece is in its journey. Every part of it changes smoothly. */
export interface Going {
  /** Spaces passed so far, with the part of the next one. */ steps: number; /** Spaces in all. */ of: number;
  /** 0 when standing, 1 at full speed. */ speed: number; /** Speeding up is above 0, braking below. */ push: number;
  /** How sharply it is turning: above 0 is to its left. */ bend: number;
  /** Rises from 0 and falls back to 0, so that anything multiplied by it starts and ends at rest. */ free: number;
}
/** What a piece does on top of travelling: up, a roll to its left, nose down, extra turn, and stretch. */
export interface Pose { y?: number; roll?: number; pitch?: number; yaw?: number; tall?: number }
/** `o` is the piece itself, for those that move their legs. It is told once more, at rest, when it has arrived. */
export type Gait = (g: Going, o?: Object3D) => Pose;

const soft = (t: number) => t * t * (3 - 2 * t), unit = (t: number) => MathUtils.clamp(t, 0, 1), PI = Math.PI;
const near = (a: number, b: number) => { const d = (b - a) % (PI * 2); return d > PI ? d - PI * 2 : d < -PI ? d + PI * 2 : d; };
/** Distance covered at time t when speed rises over the first part `r`, holds, and falls over the last. */
function cover(t: number, r: number) { const up = (x: number) => r * (x ** 3 - x ** 4 / 2), all = 1 - r; return (t < r ? up(t / r) : t > 1 - r ? all - up((1 - t) / r) : r / 2 + t - r) / all; }

/** Milliseconds for a walk of `n` spaces: slow enough to follow and count along, and long ones hurry a little. */
export const time = (n: number) => 700 + 420 * n * Math.max(0.45, Math.min(1, 12 / n));
/** For designs whose pieces have no way of their own. */
export const glide: Gait = g => ({ y: 0.07 * g.free, roll: g.bend * 0.32 * g.speed, pitch: -g.push * 0.08 });
/** `goal[0]` is where the piece stands now. `turns` are how it stands at both ends. */
export function walk(o: Object3D, goal: Vector3[], turns: [number, number], back: boolean, gait: Gait, calm: boolean) {
  const n = goal.length - 1, line = new CatmullRomCurve3(goal, false, 'centripetal'); line.arcLengthDivisions = n * 30; const len = line.getLengths(), all = len[len.length - 1], at = goal.map((_, i) => len[i * 30] / all);
  const ramp = Math.min(0.42, 1.5 / n), look = 0.55 / all, v = new Vector3();
  const go = (t: number) => cover(t, ramp);
  const head = (s: number) => { line.getTangentAt(unit(s), v); return Math.atan2(v.z, -v.x) + (back ? PI : 0); };
  const bend = (s: number) => near(head(s - look), head(s + look));
  o.rotation.order = 'YXZ'; let count = 0;
  /** Puts the piece where it is at time t, and says how many spaces it has reached. */
  return (t: number): number => {
    const s = unit(go(t)), top = 1 / (1 - ramp), dt = 0.004, sp = (x: number) => (go(unit(x + dt)) - go(unit(x - dt))) / (2 * dt) / top; while (count < n && s >= at[count + 1] - 1e-6) count++;
    const steps = count >= n ? n : count + (s - at[count]) / (at[count + 1] - at[count]), free = soft(unit(t / Math.min(0.3, 0.8 / n))) * soft(unit((1 - t) / Math.min(0.3, 0.8 / n)));
    line.getPointAt(s, o.position); const now = gait({ steps, of: n, speed: unit(sp(t)), push: calm ? 0 : MathUtils.clamp((sp(t + 0.02) - sp(t - 0.02)) * 2.5, -1, 1), bend: calm ? 0 : bend(s) * free, free }, o), p = t >= 1 ? {} : now;
    // Faces along the line, straightened out over a second when bends are wide, and as it should stand at both ends.
    const way = head(s) + (near(head(s), head(s - look)) + near(head(s), head(s + look))) / 3, a = soft(unit((s * all) / 0.7)), b = soft(unit(((1 - s) * all) / 0.7)), y0 = turns[0] + near(turns[0], way) * a, y1 = turns[1] + near(turns[1], y0) * b;
    o.position.y += Math.max(0, p.y ?? 0); o.rotation.set(p.roll ?? 0, y1 + (p.yaw ?? 0), p.pitch ?? 0); const q = p.tall ?? 0; o.scale.set(1 - q * 0.5, 1 + q, 1 - q * 0.5); return count;
  };
}
