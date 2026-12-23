// Plays a design's notes. No audio files to load or license.
import type { SoundName, Words } from './contract.ts';
let ctx: AudioContext | null = null, sounds: Words['sounds'] | null = null;
export const sound = { on: true };
export const useSounds = (w: Words) => { sounds = w.sounds; };
/** Browsers only allow sound after a press. */
export function wake() { try { ctx ??= new AudioContext(); void ctx.resume(); } catch { /* no audio here */ } }
export function play(name: SoundName, vol = 1) {
  if (!ctx || ctx.state !== 'running' || !sound.on || !sounds) return;
  for (const [f, at, len, type = 'triangle', loud = 0.8] of sounds[name]) {
    const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + at;
    o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0.14 * loud * vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + len);
    o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + len);
  }
}
