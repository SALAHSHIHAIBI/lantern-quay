// Plays a design's notes. No audio files to load or license.
import type { Note, SoundName, TouchName, Words } from './contract.ts';
let ctx: AudioContext | null = null, sounds: Words['sounds'] | null = null;
export const sound = { on: true };
export const useSounds = (w: Words) => { sounds = w.sounds; };
/** Browsers only allow sound after a press. */
export function wake() { try { ctx ??= new AudioContext(); void ctx.resume(); } catch { /* no audio here */ } }
export function play(name: SoundName | TouchName, vol = 1) {
  if (!ctx || ctx.state !== 'running' || !sound.on || !sounds) return;
  const notes = sounds[name]; if (notes) tune(notes, vol); else { const [loud, pitch] = KNOCKS[name as TouchName]; knock(loud * vol, pitch); }
}
/** Notes that belong to one thing, such as the noise a piece makes. */
export function tune(notes: Note[], vol = 1) {
  if (!ctx || ctx.state !== 'running' || !sound.on) return;
  for (const [f, at, len, type = 'triangle', loud = 0.8] of notes) {
    const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + at;
    o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0.14 * loud * vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + len);
    o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + len);
  }
}
/** How things that touch sound when a design has no notes for them: loudness, and a pitch or none for a different one each time. */
const KNOCKS: Record<TouchName, [number, number?]> = { shake: [0.25], hit: [1], note: [0.12, 2600], lift: [0.15, 1400], snap: [0.6, 3400] };
let hiss: AudioBuffer | null = null;
/** A short knock. */
function knock(loud: number, pitch = 900 + Math.random() * 700) {
  if (!ctx) return;
  if (!hiss) { hiss = ctx.createBuffer(1, ctx.sampleRate * 0.12, ctx.sampleRate); const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.014)); }
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = hiss; f.type = 'bandpass'; f.frequency.value = pitch; f.Q.value = 1.6; g.gain.value = 0.9 * loud; s.connect(f).connect(g).connect(ctx.destination); s.start();
}
