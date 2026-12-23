// One table: who is sitting where, and the game itself. It knows no words, no network and no database.
// Every change is saved first and shown second, one at a time, so a crash can never lose something people have already seen.
import { SKILLS, decide, type Skill } from '../engine/bot.ts';
import { MAX_PLAYERS } from '../engine/board.ts';
import { RuleError, actor, apply, newGame } from '../engine/engine.ts';
import type { Action, Event, State } from '../engine/types.ts';

export type SeatKind = 'phone' | 'screen' | 'bot';
/** `key` is a scrambled copy of the secret that lets a phone take its seat back. `token` is which playing piece. An empty name means the design supplies one. */
export interface Seat { name: string; kind: SeatKind; skill: Skill; key: string; token: number; auto: boolean; pad: number }
export type Status = 'lobby' | 'playing' | 'finished' | 'cancelled';
/** One game as it is saved. `screen` is a scrambled copy of the secret that lets a big screen open this table. Raise FORMAT and add a step to upgrade() when this or the engine's State changes shape. */
export interface GameRecord {
  id: string; code: string; status: Status; design: string; screen: string; seats: Seat[];
  seed: number; start: State | null; state: State | null; moves: number; format: number;
}
export const FORMAT = 1;
export function upgrade(r: GameRecord): GameRecord {
  if (r.format > FORMAT) throw new Error(`Game ${r.id} was saved by a newer version`);
  return r;
}
export interface Act { n: number; id: string; p: number; a: Action }
/** What has to be written before a change counts. `replaced` is the game this one takes the table over from. */
export interface Change { game: GameRecord; act?: Act; replaced?: GameRecord }

export const TABLE_ERRORS = ['seat-first', 'other-seat', 'no-seat', 'full', 'started', 'not-started', 'screen-only', 'few-seats', 'gone', 'unknown', 'token-taken',
  'no-table', 'seat-cleared', 'server-full', 'slow-down', 'bad-message', 'storage'] as const;
export type TableErrorCode = (typeof TABLE_ERRORS)[number];
export class TableError extends Error {
  readonly code: TableErrorCode;
  constructor(code: TableErrorCode) { super(code); this.code = code; }
}

export type Command =
  | { c: 'addBot'; skill: Skill } | { c: 'addSeat'; name: string; pad: number } | { c: 'remove'; seat: number }
  | { c: 'token'; seat: number; token: number } | { c: 'rename'; seat: number; name: string } | { c: 'design'; id: string }
  | { c: 'start' } | { c: 'restart' } | { c: 'lobby' } | { c: 'reopen'; id: string } | { c: 'auto'; seat: number; on: boolean }
  /** The big screen takes over a player whose phone is away. */
  | { c: 'sit'; seat: number }
  /** `moves` is how many actions the sender had seen, so a press meant for an earlier moment does nothing. */
  | { c: 'act'; seat: number; a: Action; moves: number };
export interface SeatView { name: string; kind: SeatKind; skill: Skill; token: number; auto: boolean; pad: number; online: boolean }
export interface View {
  code: string; design: string; seq: number; moves: number; status: Status;
  seats: SeatView[]; game: State | null; events: Event[]; you: number;
}
export interface Hooks {
  save(c: Change): Promise<void>;
  /** A game that ended at this table within the last day. */
  find(id: string): Promise<GameRecord | null>;
  changed(events: Event[]): void;
  /** The big screens are up to date, so phones may show their buttons. */
  shown(seq: number): void;
  designs: string[];
  seed(): number; id(): string;
}
/** Milliseconds: a computer player's pause, the longest wait for a big screen, and how long an absent player has before the computer steps in. */
export const PACE = { think: 700, cap: 25000, blind: 1200, away: 30000 };
const NOBODY = -1;
const cleanName = (x: unknown) => String(x ?? '').replace(/[\p{C}<>]/gu, '').trim().slice(0, 14);

export class Table {
  game: GameRecord;
  seq = 0;
  private hooks: Hooks;
  private pace: typeof PACE;
  private here = new Set<string>(); // keys of phones connected right now
  private screens = new Set<number>(); // big screens connected right now
  private waiting = new Set<number>(); // big screens still showing the latest update
  private busyUntil = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private line: Promise<unknown> = Promise.resolve();
  private closed = false;
  private done: string[];
  constructor(game: GameRecord, hooks: Hooks, done: string[] = [], pace: Partial<typeof PACE> = {}) {
    this.game = game; this.hooks = hooks; this.done = done; this.pace = { ...PACE, ...pace };
  }
  static blank(id: string, code: string, design: string, screen: string, seats: Seat[] = []): GameRecord {
    return { id, code, status: 'lobby', design, screen, seats, seed: 0, start: null, state: null, moves: 0, format: FORMAT };
  }

  /** What clients may see. The dice seed and the card order stay private, so nobody can peek ahead. */
  view(events: Event[], you: number): View {
    const { code, design, moves, status, seats, state } = this.game;
    return {
      code, design, seq: this.seq, moves, status, events, you,
      seats: seats.map(({ key, ...s }) => ({ ...s, online: s.kind !== 'phone' || this.here.has(key) })),
      game: state && { ...state, rng: 0, decks: state.decks.map(() => []) },
    };
  }
  /** Big screens are still showing the latest update. */
  get busy() { return this.busyUntil > 0; }
  seatOf(key: string) { return key ? this.game.seats.findIndex(s => s.key === key) : NOBODY; }

  // ---- People and screens coming and going ----
  screen(id: number, on: boolean) {
    if (on) this.screens.add(id); else { this.screens.delete(id); this.waiting.delete(id); this.settle(); }
    this.schedule();
  }
  phone(key: string, on: boolean) {
    if (on) this.here.add(key); else this.here.delete(key);
    this.tell([]);
  }
  /** A big screen has finished showing everything up to update `seq`. */
  showed(id: number, seq: number) { if (seq >= this.seq && this.waiting.delete(id)) this.settle(); }
  private settle() {
    if (this.waiting.size || !this.busyUntil) return;
    this.busyUntil = 0; this.hooks.shown(this.seq); this.schedule();
  }
  /** Nobody is watching: the game waits, so that it can be picked up another day. */
  private deserted() {
    const { seats } = this.game;
    if (seats.some(s => s.kind === 'phone' && this.here.has(s.key))) return false;
    return !this.screens.size || (seats.some(s => s.kind === 'phone' && !s.auto) && !seats.some(s => s.kind === 'screen'));
  }

  // ---- Changes ----
  /** Runs one change at a time. The change is worked out, saved, and only then becomes the table's state. */
  private change(make: () => Promise<{ to: Change; events?: Event[] } | null> | { to: Change; events?: Event[] } | null): Promise<void> {
    const run = this.line.then(async () => {
      if (this.closed) throw new TableError('gone');
      const r = await make();
      if (!r) return;
      try { await this.hooks.save(r.to); } catch (e) { console.error('Could not save', this.game.code, e); throw new TableError('storage'); }
      if (r.to.game.id !== this.game.id) this.done = [];
      if (r.to.act) { this.done.push(r.to.act.id); if (this.done.length > 100) this.done.shift(); }
      this.game = r.to.game;
      this.tell(r.events ?? []);
    });
    this.line = run.catch(() => {});
    return run;
  }
  private tell(events: Event[]) {
    this.seq++;
    if (events.length) { this.waiting = new Set(this.screens); this.busyUntil = Date.now() + (this.screens.size ? this.pace.cap : this.pace.blind); }
    this.hooks.changed(events);
    // Nothing new to show, and nothing still being shown.
    if (!this.busyUntil) this.hooks.shown(this.seq);
    this.schedule();
  }
  private seated(kind: SeatKind, name: unknown, key = '', skill: Skill = 'steady', pad = -1): GameRecord {
    const { seats } = this.game;
    if (this.game.status !== 'lobby') throw new TableError('started');
    if (seats.length >= MAX_PLAYERS) throw new TableError('full');
    const base = cleanName(name); let n = base;
    for (let k = 2; n && seats.some(s => s.name === n); k++) n = `${base} ${k}`;
    const token = Array.from({ length: MAX_PLAYERS }, (_, i) => i).find(i => !seats.some(s => s.token === i))!;
    return { ...this.game, seats: [...seats, { name: n, kind, skill, key, token, auto: false, pad }] };
  }
  /** Sits a phone down, or gives it back the seat it had. */
  async join(name: unknown, key: string): Promise<void> {
    this.here.add(key);
    try {
      await this.change(() => {
        const back = this.seatOf(key);
        if (back < 0) {
          const lost = this.lost(name);
          return { to: { game: lost < 0 ? this.seated('phone', name, key) : this.withSeat(lost, { key, auto: false }) } };
        }
        if (this.game.seats[back].auto) return { to: { game: this.withSeat(back, { auto: false }) } };
        this.tell([]); return null;
      });
    } catch (e) { this.here.delete(key); throw e; }
  }
  /** During a game, someone with another phone or browser may take the seat of an absent player: the one with their name, or the only one. */
  private lost(name: unknown): number {
    if (this.game.status === 'lobby') return NOBODY;
    const away = this.game.seats.flatMap((s, i) => (s.kind === 'phone' && !this.here.has(s.key) ? [i] : [])), called = cleanName(name).toLowerCase();
    return away.find(i => this.game.seats[i].name.toLowerCase() === called) ?? (away.length === 1 ? away[0] : NOBODY);
  }
  private withSeat(i: number, x: Partial<Seat>): GameRecord { return { ...this.game, seats: this.game.seats.map((s, k) => (k === i ? { ...s, ...x } : s)) }; }

  /** `by` is the sender's phone key, or null for a big screen. `id` makes a repeated send harmless. */
  command(cmd: Command, by: string | null, id: string): Promise<void> {
    return this.change(async () => {
      const g = this.game, screen = by === null, me = screen ? NOBODY : this.seatOf(by), lobby = g.status === 'lobby';
      if (!screen && me < 0) throw new TableError('seat-first');
      const seat = 'seat' in cmd ? (cmd.c === 'act' && !screen ? me : cmd.seat) : NOBODY, s = g.seats[seat];
      const mine = () => { if (!s) throw new TableError('no-seat'); if (!screen && seat !== me) throw new TableError('other-seat'); };
      const inLobby = () => { if (!lobby) throw new TableError('started'); };
      switch (cmd.c) {
        case 'act':
          if (!g.state) throw new TableError('not-started');
          if (screen && s?.kind !== 'screen') throw new TableError('other-seat');
          if (this.done.includes(id)) return null;
          if (cmd.moves !== g.moves && cmd.a?.t !== 'call') { this.tell([]); return null; }
          return this.play(seat, cmd.a, id);
        case 'auto': mine(); return { to: { game: this.withSeat(seat, { auto: !!cmd.on }) } };
        case 'sit':
          if (!screen) throw new TableError('screen-only');
          if (s?.kind !== 'phone' || this.here.has(s.key)) throw new TableError('other-seat');
          return { to: { game: this.withSeat(seat, { kind: 'screen', key: '', auto: false }) } };
        case 'addBot': return { to: { game: this.seated('bot', '', '', SKILLS.find(k => k === cmd.skill) ?? 'steady') } };
        case 'addSeat': if (!screen) throw new TableError('screen-only'); return { to: { game: this.seated('screen', cmd.name, '', 'steady', Number.isInteger(cmd.pad) ? cmd.pad : -1) } };
        case 'remove': {
          inLobby(); if (!s) throw new TableError('no-seat');
          if (!screen && s.kind !== 'bot' && seat !== me) throw new TableError('other-seat');
          return { to: { game: { ...g, seats: g.seats.filter((_, i) => i !== seat) } } };
        }
        case 'rename': inLobby(); mine(); return { to: { game: this.withSeat(seat, { name: cleanName(cmd.name) }) } };
        case 'token':
          inLobby(); if (!s) throw new TableError('no-seat');
          if (!screen && s.kind !== 'bot' && seat !== me) throw new TableError('other-seat');
          if (!Number.isInteger(cmd.token) || cmd.token < 0 || cmd.token >= MAX_PLAYERS || g.seats.some((o, i) => i !== seat && o.token === cmd.token)) throw new TableError('token-taken');
          return { to: { game: this.withSeat(seat, { token: cmd.token }) } };
        case 'design':
          if (!this.hooks.designs.includes(cmd.id)) throw new TableError('unknown');
          if (!lobby && !screen) throw new TableError('screen-only');
          return { to: { game: { ...g, design: cmd.id } } };
        case 'start': inLobby(); return this.begin(g);
        case 'restart': {
          if (!g.state) throw new TableError('not-started');
          if (!screen && g.status !== 'finished') throw new TableError('screen-only');
          return this.begin(Table.blank(this.hooks.id(), g.code, g.design, g.screen, g.seats.map(x => ({ ...x, auto: false }))), this.ended());
        }
        case 'lobby': {
          if (lobby) return null;
          if (!screen && g.status !== 'finished') throw new TableError('screen-only');
          return { to: { game: Table.blank(this.hooks.id(), g.code, g.design, g.screen, g.seats.map(x => ({ ...x, auto: false }))), replaced: this.ended() } };
        }
        case 'reopen': {
          inLobby();
          const old = await this.hooks.find(String(cmd.id));
          if (!old?.state) throw new TableError('gone');
          return { to: { game: { ...upgrade(old), status: old.state.phase.k === 'over' ? 'finished' : 'playing' }, replaced: g } };
        }
        default: throw new TableError('unknown');
      }
    });
  }
  private ended(): GameRecord { return this.game.status === 'finished' ? this.game : { ...this.game, status: 'cancelled' }; }
  private begin(g: GameRecord, replaced?: GameRecord) {
    if (g.seats.length < 2) throw new TableError('few-seats');
    const seed = this.hooks.seed(), state = newGame(g.seats.length, seed);
    return { to: { game: { ...g, status: 'playing' as const, seed, start: state, state, moves: 0 }, replaced }, events: [{ e: 'turn' as const, p: state.turn }] };
  }
  private play(p: number, a: Action, id: string) {
    const g = this.game, r = apply(g.state!, p, a), moves = g.moves + 1;
    const game: GameRecord = { ...g, state: r.state, moves, status: r.state.phase.k === 'over' ? 'finished' : 'playing' };
    return { to: { game, act: { n: moves, id, p, a } }, events: r.events };
  }

  /** Works out who is next and, when that is a computer player or someone who has gone, plays for them after a pause. */
  private schedule() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    const g = this.game;
    if (this.closed) return;
    if (this.busyUntil) { // a big screen that never answers must not hold up the table
      this.timer = setTimeout(() => { this.waiting.clear(); this.settle(); }, Math.max(0, this.busyUntil - Date.now()) + 5); return;
    }
    if (!g.state || this.deserted()) return;
    const p = actor(g.state), s = g.seats[p];
    if (!s) return;
    const wait = s.kind === 'bot' || s.auto ? this.pace.think : s.kind === 'phone' && !this.here.has(s.key) ? this.pace.away : 0;
    if (!wait) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      this.change(() => (this.game === g ? this.play(p, decide(g.state!, s.skill), this.hooks.id()) : null))
        .catch(e => { if (!this.closed) { console.error('Computer player failed', g.code, e); this.timer = setTimeout(() => this.schedule(), 5000); } });
    }, wait);
  }
  /** Finishes what is being saved, then stops. */
  async close() { await this.line; this.closed = true; if (this.timer) clearTimeout(this.timer); this.timer = null; }
}
export const errorCode = (e: unknown) => (e instanceof RuleError || e instanceof TableError ? e.code : null);
