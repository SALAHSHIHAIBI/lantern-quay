// How the Goose moves. Feet stay on the ground while the body passes over them, the head stays level, and it means every step.
import type { Going } from '../../client/contract.ts';
import type { Puppet } from './models.ts';

const sin = Math.sin, PI2 = Math.PI * 2, STEPS = 1.5; // strides for each space
/** `t` is the time in seconds, for what it does on its own; `g` is the journey, if it is on one. */
export function goose(p: Puppet, t: number, g?: Going) {
  const go = g?.free ?? 0, a = (g?.steps ?? 0) * STEPS * PI2, idle = 1 - go, breath = sin(t * 1.9) * 0.012, look = idle * (sin(t * 0.43) * 0.35 + sin(t * 1.13 + 1) * 0.22) * (sin(t * 0.21) > -0.3 ? 1 : 0.2);
  p.shift('hips', 0, go * (0.012 * Math.abs(sin(a)) - 0.008) + breath * 0.3, 0); p.turn('hips', go * 0.11 * sin(a), go * 0.10 * sin(a), -go * 0.07 + breath);
  for (const [n, w] of [['L', 0], ['R', Math.PI]] as const) { const s = sin(a + w), up = Math.max(0, Math.cos(a + w)); p.shift(`leg${n}`, 0, go * up * 0.05, 0); p.turn(`leg${n}`, -go * 0.11 * sin(a), 0, go * s * 0.62); p.turn(`foot${n}`, 0, 0, go * (-s * 0.45 - up * 0.7)); }
  const low = go * 0.42 * (0.6 + 0.4 * (g?.speed ?? 0)), nod = go * 0.10 * sin(a * 2 + 0.6); // the neck goes down and forward, like something looking for a fight
  p.turn('neck1', 0, look * 0.2, -low - nod); p.turn('neck2', 0, look * 0.25, -low * 0.35 + breath); p.turn('neck3', 0, look * 0.25, low * 0.45 + nod * 0.6); p.turn('head', -go * 0.08 * sin(a), look * 0.6 - go * 0.09 * sin(a), low * 0.75 + nod * 0.4 + idle * sin(t * 0.77) * 0.05);
  const open = go * (sin(a * 0.5) > 0.2 ? 0.34 : 0.05); p.turn('jaw', 0, 0, -open); p.turn('tail', 0, go * 0.22 * sin(a) + idle * (sin(t * 0.61) > 0.93 ? 0.3 * sin(t * 26) : 0), 0);
  const out = go * 0.16 * (0.5 + 0.5 * (g?.speed ?? 0)) * (1 + 0.25 * sin(a * 2)); p.turn('wingL', -out, -out * 0.9, 0); p.turn('wingR', out, out * 0.9, 0);
}
/** Tapped: it draws back, throws its wings up and honks at you, twice. At rest at 0 and at 1. */
export function honk(p: Puppet, t: number) {
  const back = bell(t, 0.0, 0.3), hit = bell(t, 0.2, 1), yell = Math.max(bell(t, 0.24, 0.52), bell(t, 0.52, 0.86)), flap = hit * (0.95 + 0.35 * sin(t * 44));
  p.shift('hips', hit * 0.05 - back * 0.05, 0, 0); p.turn('hips', 0, 0, back * 0.12 - hit * 0.10); for (const n of ['L', 'R']) p.turn(`leg${n}`, 0, 0, hit * 0.10 - back * 0.12);
  p.turn('neck1', 0, 0, back * 0.35 - hit * 0.75); p.turn('neck2', 0, 0, back * 0.2 - hit * 0.35 - yell * 0.12); p.turn('neck3', 0, 0, -back * 0.2 + hit * 0.45); p.turn('head', sin(t * 60) * 0.05 * yell, 0, -back * 0.3 + hit * 0.6 + yell * 0.12); p.turn('jaw', 0, 0, -yell * 0.6); p.turn('tail', 0, sin(t * 50) * 0.25 * hit, 0.3 * hit);
  p.turn('wingL', -flap, -flap * 0.55, flap * 0.25); p.turn('wingR', flap, flap * 0.55, flap * 0.25);
}
const bell = (t: number, a: number, b: number) => { const x = (t - a) / (b - a); return x <= 0 || x >= 1 ? 0 : sin(Math.PI * x) ** 0.8; };
