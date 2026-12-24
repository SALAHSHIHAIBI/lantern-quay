// Everything this screen plays: recordings when the design has them, its notes when it does not.
// Three volumes, music, effects and voices, each remembered in this browser. Music makes room while someone speaks.
import type { Note, SoundName, Sounds, TouchName, Words } from './contract.ts';
import { store } from './link.ts';

export const LEVELS = ['off', 'low', 'medium', 'high'] as const;
export type Level = (typeof LEVELS)[number];
export const PARTS = ['music', 'effects', 'voices'] as const;
export type Part = (typeof PARTS)[number];
const GAIN: Record<Level, number> = { off: 0, low: 0.3, medium: 0.6, high: 1 }, LOUD: Record<Part, number> = { music: 0.35, effects: 1, voices: 1.6 };
const FIRST: Record<Part, Level> = { music: 'low', effects: 'medium', voices: 'medium' };

const NONE: Sounds = {};
let ctx: AudioContext | null = null, notes: Words['sounds'] | null = null, files: Sounds = NONE, music: { stop(): void } | null = null, talk: AudioBufferSourceNode | null = null, wanted = false, turn = 0;
let out: GainNode, duck: GainNode; const bus = {} as Record<Part, GainNode>, loaded = new Map<string, Promise<AudioBuffer | null>>();
/** Only the screen that opened the table plays music and talks by itself. Several screens can stand in one room. */
let leads = false;

const levelOf = (p: Part): Level => LEVELS.find(l => l === store.get(`vol-${p}`)) ?? (p === 'effects' || leads ? FIRST[p] : 'off');
export const sound = {
  get on() { return store.get('mute') !== 'yes'; },
  set on(yes: boolean) { store.set('mute', yes ? '' : 'yes'); mix(); },
  level: levelOf,
  /** The next louder setting, and off after the loudest. */
  next(p: Part) { store.set(`vol-${p}`, LEVELS[(LEVELS.indexOf(levelOf(p)) + 1) % LEVELS.length]); mix(); },
  get songs() { return files.music ?? []; },
  /** The song that repeats, or null when all of them play in turn. That is also how it starts, and what is left when the chosen song is gone. */
  get song() { return sound.songs.find(s => s.name === store.get('song')) ?? null; },
  /** Choosing one also turns the music up when it was off. */
  choose(name: string | null) { store.set('song', name ?? ''); if (levelOf('music') === 'off') store.set('vol-music', 'low'); stopMusic(); mix(); },
  /** Strong language from the commentators. Nobody hears it until somebody turns it on in this browser. */
  get adults() { return !!files.talk?.adults && store.get('adults') === 'yes'; },
  set adults(yes: boolean) { store.set('adults', yes ? 'yes' : ''); hush(); },
  has: (p: Part) => p === 'effects' || !!(p === 'music' ? files.music?.length : files.talk),
};
function mix() {
  if (!ctx) return; const t = ctx.currentTime; out.gain.setTargetAtTime(sound.on ? 1 : 0, t, 0.03);
  for (const p of PARTS) bus[p].gain.setTargetAtTime(GAIN[levelOf(p)] * LOUD[p], t, 0.05);
  if (wanted) startMusic();
}
export function useSounds(w: Words, s = NONE) {
  if (files !== s) { stopMusic(); loaded.clear(); } notes = w.sounds; files = s;
  if (ctx) { ready(); if (wanted) startMusic(); }
}
export function lead(yes: boolean) { if (leads === yes) return; leads = yes; mix(); }
/** Browsers only allow sound after a press. */
export function wake() {
  try {
    if (!ctx) {
      ctx = new AudioContext(); out = ctx.createGain(); duck = ctx.createGain(); const limit = ctx.createDynamicsCompressor(); limit.threshold.value = -8; out.connect(limit).connect(ctx.destination);
      for (const p of PARTS) bus[p] = ctx.createGain(); bus.music.connect(duck).connect(out); bus.effects.connect(out); bus.voices.connect(out); mix(); ready();
    }
    void ctx.resume();
  } catch { /* no audio here */ }
}
/** Fetches a file once. A file that does not come leaves silence, never an error. */
function load(url: string) {
  let b = loaded.get(url); if (!b) loaded.set(url, b = fetch(url).then(r => { if (!r.ok) throw new Error(url); return r.arrayBuffer(); }).then(d => ctx!.decodeAudioData(d)).catch(() => { loaded.delete(url); return null; }));
  return b;
}
/** Gets the effects before they are needed, because a late knock is worse than none. */
function ready() { for (const e of Object.values(files.effects ?? {})) for (const f of e.files) void load(f); }
function start(b: AudioBuffer, to: AudioNode, loud: number, at = 0) { const s = ctx!.createBufferSource(), g = ctx!.createGain(); s.buffer = b; g.gain.value = loud; s.connect(g).connect(to); s.start(ctx!.currentTime + at); return { s, g }; }

export function play(name: SoundName | TouchName, vol = 1) {
  if (!ctx || ctx.state !== 'running' || !sound.on || levelOf('effects') === 'off' || !notes) return; const asked = ctx.currentTime, e = files.effects?.[name];
  if (!e) { tones(name, vol); return; }
  const list = e.together ? e.files : [e.files[turn++ % e.files.length]];
  void Promise.all(list.map(load)).then(all => { let at = 0; if (ctx!.currentTime - asked > 0.25) return; for (const b of all) if (b) { start(b, bus.effects, (e.loud ?? 1) * vol, at); at += b.duration * 0.7; } });
}

// ---- Music ----
/** Music plays while there is a table to play at. */
export function playMusic(yes: boolean) { wanted = yes; if (yes) startMusic(); else stopMusic(); }
function stopMusic() { music?.stop(); music = null; }
function startMusic(k = 0) {
  const only = sound.song, list = only ? [only] : sound.songs; if (levelOf('music') === 'off' || !sound.on) { stopMusic(); return; } if (music || !ctx || !list.length) return;
  const { file } = list[k % list.length]; let over = false, now: ReturnType<typeof start> | null = null;
  music = { stop() { over = true; if (now) { now.g.gain.setTargetAtTime(0, ctx!.currentTime, 0.4); now.s.stop(ctx!.currentTime + 2); } } };
  void load(file).then(b => {
    loaded.delete(file); // a decoded track is large, so only the one that plays is kept
    if (over) return; if (!b) { music = null; return; }
    now = start(b, bus.music, 1);
    now.s.onended = () => { if (over) return; music = null; if (wanted) startMusic(k + 1); };
  });
}

// ---- Voices ----
let chat = 0, speaking = false;
/** Whether the commentators may talk here, whether one is talking, and the time in seconds, which stands still while there is no sound. */
export const voices = { get on() { return !!ctx && ctx.state === 'running' && sound.on && !!files.talk && levelOf('voices') !== 'off'; }, get busy() { return speaking; }, get now() { return ctx?.currentTime ?? 0; } };
/** Says a few recordings one after another. `hush` ends them early, and a new exchange replaces an old one. It tells when the last word was spoken, or null when it was cut short. */
export async function speak(urls: string[]): Promise<number | null> {
  if (!voices.on) return null; hush(); const me = chat; speaking = true;
  try {
    const all = urls.map(load);
    for (const [k, one] of all.entries()) {
      const asked = voices.now, b = await one; if (me !== chat) return null; if (!b || (!k && voices.now - asked > 1.5)) return voices.now;
      const { s } = start(b, bus.voices, 1); talk = s; duck.gain.setTargetAtTime(0.3, voices.now, 0.08);
      await new Promise<void>(done => { s.onended = () => done(); }); if (me !== chat) return null;
    }
    return voices.now;
  } finally { for (const u of urls) loaded.delete(u); if (me === chat) quiet(); }
}
function quiet() { talk = null; speaking = false; duck?.gain.setTargetAtTime(1, voices.now, 0.4); }
export function hush() { chat++; talk?.stop(); quiet(); }

// ---- Notes, for a sound that has no recording ----
function tones(name: SoundName | TouchName, vol: number) { const list = notes![name]; if (list) tune(list, vol); else { const [loud, pitch] = KNOCKS[name as TouchName]; knock(loud * vol, pitch); } }
/** Notes that belong to one thing, such as the noise a piece makes. */
export function tune(list: Note[], vol = 1) {
  if (!ctx || ctx.state !== 'running' || !sound.on || levelOf('effects') === 'off') return;
  for (const [f, at, len, type = 'triangle', loud = 0.8] of list) {
    const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + at;
    o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0.14 * loud * vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + len);
    o.connect(g).connect(bus.effects); o.start(t); o.stop(t + len);
  }
}
/** How things that touch sound when a design has nothing for them: loudness, and a pitch or none for a different one each time. */
const KNOCKS: Record<TouchName, [number, number?]> = { shake: [0.25], hit: [1], note: [0.12, 2600], lift: [0.15, 1400], snap: [0.6, 3400] };
let hiss: AudioBuffer | null = null;
/** A short knock. */
function knock(loud: number, pitch = 900 + Math.random() * 700) {
  if (!ctx) return;
  if (!hiss) { hiss = ctx.createBuffer(1, ctx.sampleRate * 0.12, ctx.sampleRate); const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.014)); }
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = hiss; f.type = 'bandpass'; f.frequency.value = pitch; f.Q.value = 1.6; g.gain.value = 0.9 * loud; s.connect(f).connect(g).connect(bus.effects); s.start();
}
