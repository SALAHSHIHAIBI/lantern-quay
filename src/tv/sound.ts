// Small synthesised sounds, so there are no audio files to load or license.
let ctx: AudioContext | null = null;
export const sound = { on: true };
export function wake() { try { ctx ??= new AudioContext(); void ctx.resume(); } catch { /* no audio here */ } }
function tone(f: number, at: number, len: number, type: OscillatorType = 'triangle', vol = 0.12) {
  if (!ctx || ctx.state !== 'running' || !sound.on) return;
  const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + at;
  o.type = type; o.frequency.value = f; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len);
  o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + len);
}
export const play = {
  dice: () => { for (let i = 0; i < 6; i++) tone(180 + (i % 3) * 70, i * 0.09, 0.05, 'square', 0.05); },
  step: () => tone(330, 0, 0.05, 'sine', 0.06),
  coin: () => { tone(990, 0, 0.1); tone(1480, 0.07, 0.2); },
  pay: () => { tone(300, 0, 0.12); tone(220, 0.1, 0.2); },
  horn: () => { tone(110, 0, 0.7, 'sawtooth', 0.06); tone(147, 0, 0.7, 'sawtooth', 0.05); },
  build: () => { tone(520, 0, 0.09); tone(780, 0.09, 0.09); tone(1040, 0.18, 0.22); },
  win: () => [392, 494, 587, 784, 988].forEach((f, i) => tone(f, i * 0.14, 0.4)),
};
