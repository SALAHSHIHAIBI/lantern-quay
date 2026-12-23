// One table: who is sitting where, the settings, and the game itself.
// Runs inside the Node server for phone play, and inside the page for the single-file build.
import { decide, type Skill } from '../engine/bot.ts';
import { actor, apply, newGame } from '../engine/engine.ts';
import type { Action, Config, Event, State } from '../engine/types.ts';
import { totalMs } from './pace.ts';

export type SeatKind = 'phone' | 'couch' | 'bot';
export interface Seat { name: string; kind: SeatKind; skill: Skill; token: string; online: boolean; auto: boolean; pad: number }
export const PRESETS = {
  quick: { label: 'Quick', note: '12 rounds, 2 free deeds each', config: { roundCap: 12, tideEvery: 3, dealt: 2, target: 0 } },
  standard: { label: 'Standard', note: '20 rounds, 1 free deed each', config: { roundCap: 20, tideEvery: 4, dealt: 1, target: 0 } },
  race: { label: 'Fortune race', note: 'First to 4,000, or 30 rounds', config: { roundCap: 30, tideEvery: 4, dealt: 1, target: 4000 } },
  long: { label: 'Last afloat', note: 'No round limit', config: { roundCap: 0, tideEvery: 5, dealt: 0, target: 0 } },
} satisfies Record<string, { label: string; note: string; config: Partial<Config> }>;
export type PresetId = keyof typeof PRESETS;

export type Command =
  | { c: 'addBot'; skill: Skill } | { c: 'addCouch'; name: string; pad: number } | { c: 'remove'; seat: number }
  | { c: 'preset'; id: PresetId } | { c: 'rule'; rule: 'auctions' | 'fairPot'; on: boolean }
  | { c: 'start' } | { c: 'lobby' } | { c: 'auto'; seat: number; on: boolean }
  | { c: 'act'; seat: number; a: Action };
export interface View {
  code: string; preset: PresetId; auctions: boolean; fairPot: boolean;
  seats: Omit<Seat, 'token'>[]; game: State | null; events: Event[]; you: number;
}
export interface Saved {
  code: string; seats: Seat[]; preset: PresetId; auctions: boolean; fairPot: boolean; game: State | null;
  replay: { seed: number; config: Partial<Config>; names: string[]; actions: [number, Action][] } | null;
}
const BOT_NAMES = ['Barnaby', 'Odalys', 'Fennimore', 'Quill', 'Marisol', 'Tobermory', 'Isolde', 'Pim'];
const AWAY_MS = 30000;
const NOBODY = -1;

export class Room {
  seats: Seat[] = [];
  preset: PresetId = 'standard'; auctions = true; fairPot = true;
  game: State | null = null;
  replay: Saved['replay'] = null;
  private readyAt = 0; // when the big screen will have finished showing what just happened
  private timer: ReturnType<typeof setTimeout> | null = null;
  readonly code: string;
  private changed: (events: Event[]) => void;
  private newSeed: () => number;
  constructor(code: string, changed: (events: Event[]) => void, newSeed: () => number) {
    this.code = code; this.changed = changed; this.newSeed = newSeed;
  }
  static restore(d: Saved, changed: (events: Event[]) => void, newSeed: () => number): Room {
    const r = new Room(d.code, changed, newSeed);
    r.seats = d.seats.map(s => ({ ...s, online: s.kind !== 'phone' }));
    r.preset = d.preset; r.auctions = d.auctions; r.fairPot = d.fairPot; r.game = d.game; r.replay = d.replay;
    r.schedule([]);
    return r;
  }
  save(): Saved {
    const { code, seats, preset, auctions, fairPot, game, replay } = this;
    return { code, seats, preset, auctions, fairPot, game, replay };
  }
  /** What clients may see. The dice seed and the card order stay private, so nobody can peek ahead. */
  view(events: Event[], you: number): View {
    return {
      code: this.code, preset: this.preset, auctions: this.auctions, fairPot: this.fairPot, events, you,
      seats: this.seats.map(({ token: _, ...s }) => s),
      game: this.game && { ...this.game, rng: 0, deck: [] },
    };
  }
  seatOf(token: string) { return token ? this.seats.findIndex(s => s.token === token) : NOBODY; }

  join(name: string, token: string): number {
    const back = this.seatOf(token);
    if (back >= 0) { Object.assign(this.seats[back], { online: true, auto: false }); this.update([]); return back; }
    if (this.game) throw new Error('This game has already started');
    this.add(name, 'phone', token); this.update([]);
    return this.seats.length - 1;
  }
  leave(token: string) {
    const i = this.seatOf(token);
    if (i >= 0) { this.seats[i].online = false; this.update([]); }
  }
  private add(name: string, kind: SeatKind, token = '', skill: Skill = 'steady', pad = -1) {
    if (this.seats.length >= 6) throw new Error('The table is full');
    let n = String(name ?? '').replace(/[\p{C}<>]/gu, '').trim().slice(0, 12) || 'Captain';
    const base = n;
    for (let k = 2; this.seats.some(s => s.name === n); k++) n = `${base} ${k}`;
    this.seats.push({ name: n, kind, skill, token, online: true, auto: false, pad });
  }

  /** `by` is the sender's seat, or 'screen' for the big screen itself. */
  command(cmd: Command, by: number | 'screen') {
    const screen = by === 'screen';
    if (!screen && !this.seats[by]) throw new Error('Take a seat first');
    if (cmd.c === 'act') {
      const seat = screen ? cmd.seat : by, s = this.seats[seat];
      if (screen && s?.kind !== 'couch') throw new Error('That captain plays from their own phone');
      this.play(seat, cmd.a); return;
    }
    if (cmd.c === 'auto') {
      if (!this.seats[cmd.seat] || (!screen && cmd.seat !== by)) throw new Error('No such seat');
      this.seats[cmd.seat].auto = !!cmd.on; this.update([]); return;
    }
    if (cmd.c === 'lobby') {
      if (this.game && this.game.phase.k !== 'over' && !screen) throw new Error('The game is still going');
      this.game = null; this.seats.forEach(s => { s.auto = false; }); this.update([]); return;
    }
    if (this.game) throw new Error('The game has already started');
    switch (cmd.c) {
      case 'addBot': {
        const skill = (['easy', 'steady', 'sharp'] as const).find(k => k === cmd.skill) ?? 'steady';
        this.add(BOT_NAMES.find(n => !this.seats.some(s => s.name === n))!, 'bot', '', skill); break;
      }
      case 'addCouch':
        if (!screen) throw new Error('Only the big screen can do that');
        this.add(cmd.name, 'couch', '', 'steady', Number.isInteger(cmd.pad) ? cmd.pad : -1); break;
      case 'remove': {
        const s = this.seats[cmd.seat];
        if (!s || (!screen && s.kind !== 'bot' && cmd.seat !== by)) throw new Error('You cannot remove that captain');
        this.seats.splice(cmd.seat, 1); break;
      }
      case 'preset': if (Object.hasOwn(PRESETS, cmd.id)) this.preset = cmd.id; break;
      case 'rule': if (cmd.rule === 'auctions' || cmd.rule === 'fairPot') this[cmd.rule] = !!cmd.on; break;
      case 'start': {
        const seed = this.newSeed(), names = this.seats.map(s => s.name);
        const config = { ...PRESETS[this.preset].config, auctions: this.auctions, fairPot: this.fairPot };
        this.game = newGame(names, seed, config);
        this.replay = { seed, config, names, actions: [] };
        this.update([{ e: 'turn', p: this.game.turn, round: 1, tide: false }]); return;
      }
      default: throw new Error('Unknown command');
    }
    this.update([]);
  }
  private play(p: number, a: Action) {
    if (!this.game) throw new Error('The game has not started');
    const r = apply(this.game, p, a);
    this.game = r.state; this.replay?.actions.push([p, a]);
    this.update(r.events);
  }
  private update(events: Event[]) { this.schedule(events); this.changed(events); }
  private schedule(events: Event[]) {
    if (this.timer) { clearTimeout(this.timer); this.timer = null; }
    this.readyAt = Math.max(this.readyAt, Date.now()) + totalMs(events);
    const p = this.game ? actor(this.game) : NOBODY, s = this.seats[p];
    if (!s) return;
    const wait = s.kind === 'bot' || s.auto ? 700 + Math.max(0, this.readyAt - Date.now()) : s.kind === 'phone' && !s.online ? AWAY_MS : 0;
    if (wait) this.timer = setTimeout(() => { this.timer = null; if (this.game) this.play(p, decide(this.game, s.skill)); }, wait);
  }
  close() { if (this.timer) clearTimeout(this.timer); this.timer = null; }
}
