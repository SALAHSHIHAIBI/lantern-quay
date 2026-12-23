// Mulberry32. The whole generator is one 32-bit number, so it lives inside the game state.
export function next(rng: number): { rng: number; value: number } {
  const a = (rng + 0x6d2b79f5) >>> 0;
  let t = a;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return { rng: a, value: ((t ^ (t >>> 14)) >>> 0) / 4294967296 };
}
/** Stirs more numbers into the generator. Each one can lead anywhere, and none makes any outcome likelier. */
export function mix(rng: number, ...more: number[]): number {
  let h = rng >>> 0;
  for (const n of more) { h = Math.imul(h ^ (n | 0), 0x9e3779b1); h ^= h >>> 15; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; }
  return h >>> 0;
}
export function int(holder: { rng: number }, n: number): number {
  const r = next(holder.rng);
  holder.rng = r.rng;
  return Math.floor(r.value * n);
}
export function shuffle<T>(holder: { rng: number }, items: T[]): T[] {
  const a = items.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = int(holder, i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
