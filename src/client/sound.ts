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
let hiss: AudioBuffer | null = null;
/** A short knock, for things that touch: dice on felt, paper on wood. `loud` from 0 to 1. */
export function clack(loud: number, pitch = 900 + Math.random() * 700) {
  if (!ctx || ctx.state !== 'running' || !sound.on) return;
  if (!hiss) { hiss = ctx.createBuffer(1, ctx.sampleRate * 0.12, ctx.sampleRate); const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.014)); }
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = hiss; f.type = 'bandpass'; f.frequency.value = pitch; f.Q.value = 1.6; g.gain.value = 0.9 * loud; s.connect(f).connect(g).connect(ctx.destination); s.start();
}
