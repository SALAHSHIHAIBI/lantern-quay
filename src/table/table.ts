// One table: who is sitting where, and the game itself. It knows no words, no network and no database.
// Every change is saved first and shown second, one at a time, so a crash can never lose something people have already seen.
import { SKILLS, decide, type Skill } from '../engine/bot.ts';
import { MAX_PLAYERS } from '../engine/board.ts';
import { RuleError, actor, apply, newGame } from '../engine/engine.ts';
import type { Action, Event, State, Throw } from '../engine/types.ts';

export type SeatKind = 'phone' | 'screen' | 'bot';
/** `key` is a scrambled copy of the secret that lets a phone take its seat back. `token` is which playing piece. An empty name means the design supplies one. */
export interface Seat { name: string; kind: SeatKind; skill: Skill; key: string; token: number; auto: boolean; pad: number }
export type Status = 'lobby' | 'playing' | 'finished' | 'cancelled';
/** One game as it is saved. `screen` is a scrambled copy of the secret that lets a big screen open this table. Raise FORMAT and add a step to upgrade() when this or the engine's State changes shape. */
export interface GameRecord {
  id: string; code: string; status: Status; design: string; screen: string; seats: Seat[];
  seed: number; start: State | null; state: State | null; moves: number; format: number;
  room: Room;
}
/** Why a game is standing still, if it is: the host paused it, or everybody left. `asked` lists the seats that want to go on. */
export interface Room {
  paused: '' | 'host' | 'left'; asked: number[];
  /** How fast every screen shows things, and whether the game waits while an agreed trade is shown. Missing in games saved before these existed. */
  pace?: Pace; trades?: Trades;
  /** Pieces somebody has settled on. The others were only handed out, so anyone may still take one. */
  settled?: number[];
  /** Before a game: everyone is here, and now they choose their pieces. */
  choosing?: boolean;
  /** How often each seat has thrown the board over in this game. It is only for show, and never touches the game. */
  flips?: number[];
}
/** Times a player may throw the board over in one game, and milliseconds between any two, so that everyone can see each of them. */
export const FLIPS = 3, FLIP_GAP = 5000;
export const PACES = ['relaxed', 'brisk', 'fast'] as const;
export type Pace = (typeof PACES)[number];
export const TRADES = ['stop', 'side'] as const;
export type Trades = (typeof TRADES)[number];
const OPEN: Room = { paused: '', asked: [] };
/** Pauses or goes on, and keeps what the host has set. */
const now = (r: Room, paused: Room['paused'] = ''): Room => ({ ...r, paused, asked: [], choosing: false });
/** The same for a new game, in which nobody has thrown the board over yet. */
const anew = (r: Room): Room => { const { flips: _, ...x } = now(r); return x; };
export const FORMAT = 1;
export function upgrade(r: GameRecord): GameRecord {
  if (r.format > FORMAT) throw new Error(`Game ${r.id} was saved by a newer version`);
  return r;
}
export interface Act { n: number; id: string; p: number; a: Action }
/** What has to be written before a change counts. `replaced` is the game this one takes the table over from. */
export interface Change { game: GameRecord; act?: Act; replaced?: GameRecord }

export const TABLE_ERRORS = ['seat-first', 'other-seat', 'no-seat', 'full', 'started', 'not-started', 'screen-only', 'few-seats', 'gone', 'unknown', 'token-taken', 'bad-pass', 'not-let-in', 'paused', 'ask-host',
  'no-table', 'seat-cleared', 'server-full', 'slow-down', 'bad-message', 'storage'] as const;
export type TableErrorCode = (typeof TABLE_ERRORS)[number];
export class TableError extends Error {
  readonly code: TableErrorCode;
  constructor(code: TableErrorCode) { super(code); this.code = code; }
}

export type Command =
  | { c: 'addBot'; skill: Skill } | { c: 'addSeat'; name: string; pad: number } | { c: 'remove'; seat: number }
  | { c: 'token'; seat: number; token: number } | { c: 'rename'; seat: number; name: string } | { c: 'design'; id: string }
  /** The host goes on from joining to choosing pieces, or back. */
  | { c: 'choose'; on: boolean }
  | { c: 'start' } | { c: 'restart' } | { c: 'lobby' } | { c: 'reopen'; id: string } | { c: 'auto'; seat: number; on: boolean }
  /** The big screen takes over a player whose phone is away. */
  | { c: 'sit'; seat: number }
  /** A player leaves the game for good. The host may do it for someone who is not coming back. */
  | { c: 'surrender'; seat: number }
  | { c: 'pause' } | { c: 'resume' }
  /** The host sets how the table is shown. */
  | { c: 'set'; pace?: Pace; trades?: Trades }
  /** A player would like a paused game to go on. */
  | { c: 'ask' }
  /** A player throws the board over, for show. It comes back as it was. */
  | { c: 'flip'; seat: number }
  /** `moves` is how many actions the sender had seen, so a press meant for an earlier moment does nothing. */
  | { c: 'act'; seat: number; a: Action; moves: number };
export interface SeatView { name: string; kind: SeatKind; skill: Skill; token: number; auto: boolean; pad: number; online: boolean; /** This player has the board on their own screen. */ board: boolean }
export interface View {
  code: string; design: string; seq: number; moves: number; status: Status;
  seats: SeatView[]; game: State | null; events: Event[]; you: number;
  /** May start over, stop the game and let people back in. */
  host: boolean;
  /** Whoever opened the table is here. */
  led: boolean;
  room: Room;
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
/** Milliseconds: a computer player's pause, the longest wait for a big screen, how long slower screens have once the first is done, a pause when there is no screen, how long an absent player has before the computer steps in, and how long everybody may be gone before the game is paused. */
export const PACE = { think: 700, cap: 60000, grace: 2500, blind: 1200, away: 30000, left: 15000 };
const NOBODY = -1;
const cleanName = (x: unknown) => String(x ?? '').replace(/[\p{C}<>]/gu, '').trim().slice(0, 14);

export class Table {
  game: GameRecord;
  seq = 0;
  private hooks: Hooks;
  private pace: typeof PACE;
  private here = new Set<string>(); // keys of phones connected right now
  private screens = new Set<number>(); // every screen showing the board right now
  private hosts = new Set<number>(); // those that opened the table, and carry the players who share them
  private boards = new Map<number, string>(); // whose own screen it is, by key
  private absent = new Set<number>(); // seats the computer is playing until they come back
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
    return { id, code, status: 'lobby', design, screen, seats, seed: 0, start: null, state: null, moves: 0, format: FORMAT, room: OPEN };
  }

  /** What clients may see. The dice seed and the card order stay private, so nobody can peek ahead. */
  view(events: Event[], you: number, screen = false): View {
    const { code, design, moves, status, seats, state, room } = this.game;
    return {
      code, design, seq: this.seq, moves, status, events, you, host: screen || this.leads(you), led: this.hosts.size > 0, room,
      seats: seats.map(({ key, ...s }) => ({ ...s, online: s.kind === 'bot' || !this.away({ ...s, key }), board: !!key && [...this.boards.values()].includes(key) })),
      game: state && { ...state, rng: 0, decks: state.decks.map(() => []) },
    };
  }
  /** Big screens are still showing the latest update. */
  get busy() { return this.busyUntil > 0; }
  seatOf(key: string) { return key ? this.game.seats.findIndex(s => s.key === key) : NOBODY; }

  // ---- People and screens coming and going ----
  /** `whose` is the key of the player it belongs to, or null for a big screen that hosts the table. */
  screen(id: number, on: boolean, whose: string | null = null) {
    if (on) { this.screens.add(id); if (whose === null) this.hosts.add(id); else this.boards.set(id, whose); }
    else { if (!this.screens.has(id)) return; this.screens.delete(id); this.hosts.delete(id); this.boards.delete(id); this.waiting.delete(id); this.settle(); }
    this.tell([]); this.reunite();
  }
  phone(key: string, on: boolean) {
    if (on) this.here.add(key); else this.here.delete(key);
    this.tell([]); this.reunite();
  }
  /** Not here: their phone and screen are gone, or the big screen they share is. */
  private away(s: Pick<Seat, 'kind' | 'key'>) { return s.kind === 'phone' ? !this.here.has(s.key) : s.kind === 'screen' && !this.hosts.size; }
  /** With no big screen hosting, the first player who is here, and still in the game if possible, looks after the table, until it is back. */
  leads(seat: number) { return seat >= 0 && !this.hosts.size && seat === this.caretaker(); }
  private caretaker() { const here = this.game.seats.flatMap((s, i) => (s.kind === 'phone' && this.here.has(s.key) ? [i] : [])); return here.find(i => this.plays(i)) ?? here[0]; }
  /** Without the host, a paused game goes on once every other player is here and has asked. One player alone cannot do that to somebody else. */
  private agreed(asked: number[]) {
    const { seats } = this.game, others = seats.flatMap((s, i) => (s.kind === 'phone' && this.plays(i) ? [i] : [])), people = seats.filter((s, i) => s.kind !== 'bot' && this.plays(i)).length;
    return !this.hosts.size && others.length > 0 && others.every(i => asked.includes(i) && !this.away(seats[i])) && (others.length > 1 || people === 1);
  }
  /** After everybody left, the game goes on by itself as soon as they are all back with the host. */
  private reunite() {
    if (this.game.room.paused === 'left' && this.hosts.size && !this.empty.length) void this.change(() => (this.game.room.paused === 'left' ? { to: { game: { ...this.game, room: now(this.game.room) } } } : null)).catch(() => {});
  }
  /** A screen has finished showing everything up to update `seq`. `idle`: it had nothing to show it on, so it says nothing about how long others need. */
  showed(id: number, seq: number, idle = false) {
    if (seq < this.seq || !this.waiting.delete(id)) return;
    // One slow computer must not hold up everyone else.
    if (this.waiting.size && !idle) { this.busyUntil = Math.min(this.busyUntil, Date.now() + this.pace.grace); this.schedule(); }
    this.settle();
  }
  private settle() {
    if (this.waiting.size || !this.busyUntil) return;
    this.busyUntil = 0; this.hooks.shown(this.seq); this.schedule();
  }
  /** Still in the game, or it has not started. */
  private plays(i: number) { return !this.game.state?.players[i]?.out; }
  /** Nobody is watching: the game waits, so that it can be picked up another day. */
  private deserted() {
    const { seats } = this.game;
    if (seats.some(s => s.kind === 'phone' && this.here.has(s.key))) return false;
    return !this.hosts.size || (seats.some((s, i) => s.kind === 'phone' && !s.auto && this.plays(i)) && !seats.some(s => s.kind === 'screen'));
  }

  // ---- Changes ----
  /** Runs one change at a time. The change is worked out, saved, and only then becomes the table's state. */
  private change(make: () => Promise<{ to: Change; events?: Event[] } | null> | { to: Change; events?: Event[] } | null): Promise<void> {
    const run = this.line.then(async () => {
      if (this.closed) throw new TableError('gone');
      const r = await make();
      if (!r) return;
      try { await this.hooks.save(r.to); } catch (e) { console.error('Could not save', this.game.code, e); throw new TableError('storage'); }
      if (r.to.game.id !== this.game.id) { this.done = []; this.absent.clear(); }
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
        if (back < 0) return { to: { game: this.seated('phone', name, key) } };
        if (this.game.seats[back].auto) return { to: { game: this.withSeat(back, { auto: false }) } };
        this.tell([]); return null;
      });
    } catch (e) { this.here.delete(key); throw e; }
    this.reunite();
  }
  /** Seats whose player is not here, which the host may give to someone. */
  get empty(): number[] { return this.game.seats.flatMap((s, i) => (this.away(s) && this.plays(i) ? [i] : [])); }
  /** The absent player with this name. The host decides whether it is really them. */
  lost(name: unknown): number { const called = cleanName(name).toLowerCase(); return this.empty.find(i => this.game.seats[i].name.toLowerCase() === called) ?? NOBODY; }
  /** Gives an absent player's seat to a new key. */
  give(seat: number, key: string, name: unknown) { return this.change(() => { const s = this.game.seats[seat]; if (!s || !this.away(s)) throw new TableError('other-seat'); return { to: { game: this.withSeat(seat, { kind: 'phone', key, name: cleanName(name) || s.name, auto: false, pad: -1 }) } }; }); }
  private withSeat(i: number, x: Partial<Seat>): GameRecord { return { ...this.game, seats: this.game.seats.map((s, k) => (k === i ? { ...s, ...x } : s)) }; }

  /** `by` is the sender's phone key, or null for a big screen. `id` makes a repeated send harmless. */
  command(cmd: Command, by: string | null, id: string): Promise<void> {
    return this.change(async () => {
      const g = this.game, screen = by === null, me = screen ? NOBODY : this.seatOf(by), lobby = g.status === 'lobby', host = screen || this.leads(me);
      if (!screen && me < 0) throw new TableError('seat-first');
      const seat = 'seat' in cmd ? (cmd.c === 'act' && !screen ? me : cmd.seat) : NOBODY, s = g.seats[seat];
      const mine = () => { if (!s) throw new TableError('no-seat'); if (!screen && seat !== me) throw new TableError('other-seat'); };
      const inLobby = () => { if (!lobby) throw new TableError('started'); }, hostOnly = () => { if (!host) throw new TableError('ask-host'); };
      switch (cmd.c) {
        case 'act':
          if (!g.state) throw new TableError('not-started');
          if (screen && s?.kind !== 'screen') throw new TableError('other-seat');
          if (this.done.includes(id)) return null;
          if (g.room.paused) throw new TableError('paused');
          if (cmd.moves !== g.moves && cmd.moves < this.since && !['call', 'surrender', 'leave'].includes(cmd.a?.t)) { this.tell([]); return null; }
          return this.play(seat, cmd.a?.t === 'roll' ? this.fair(cmd.a.how) : cmd.a, id);
        case 'auto': if (!s) throw new TableError('no-seat'); if (!(cmd.on && this.away(s)) && !host) mine(); return { to: { game: this.withSeat(seat, { auto: !!cmd.on }) } };
        case 'sit':
          if (!screen) throw new TableError('screen-only');
          if (s?.kind !== 'phone' || this.here.has(s.key)) throw new TableError('other-seat');
          return { to: { game: this.withSeat(seat, { kind: 'screen', key: '', auto: false }) } };
        case 'surrender': if (!g.state) throw new TableError('not-started'); if (this.done.includes(id)) return null; if (!s) throw new TableError('no-seat'); if (!host && seat !== me) throw new TableError('other-seat'); return this.play(seat, { t: 'surrender' }, id);
        case 'pause': if (!screen) throw new TableError('ask-host'); return g.status === 'playing' && !g.room.paused ? { to: { game: { ...g, room: now(g.room, 'host') } } } : null;
        case 'resume': if (!g.room.paused) return null; if (!screen) throw new TableError('ask-host'); return this.resume(g);
        case 'ask': {
          if (!g.room.paused || me < 0) return null; const asked = [...new Set([...g.room.asked, me])];
          return this.agreed(asked) ? this.resume(g) : { to: { game: { ...g, room: { ...g.room, asked } } } };
        }
        case 'flip': {
          const at = screen ? cmd.seat : me, flips = g.seats.map((_, i) => g.room.flips?.[i] ?? 0), who = g.seats[at]; if (!who) throw new TableError('no-seat'); if (who.kind !== (screen ? 'screen' : 'phone')) throw new TableError('other-seat');
          if (g.status !== 'playing' || g.room.paused || !this.plays(at) || flips[at] >= FLIPS || Date.now() - this.flipped < FLIP_GAP) return null;
          this.flipped = Date.now(); flips[at]++; return { to: { game: { ...g, room: { ...g.room, flips } } } };
        }
        case 'addBot': hostOnly(); return { to: { game: this.seated('bot', '', '', SKILLS.find(k => k === cmd.skill) ?? 'steady') } };
        case 'addSeat': if (!screen) throw new TableError('screen-only'); return { to: { game: this.seated('screen', cmd.name, '', 'steady', Number.isInteger(cmd.pad) ? cmd.pad : -1) } };
        case 'remove': {
          inLobby(); if (!s) throw new TableError('no-seat');
          if (!screen && s.kind !== 'bot' && seat !== me) throw new TableError('other-seat');
          return { to: { game: { ...g, seats: g.seats.filter((_, i) => i !== seat), room: { ...g.room, settled: (g.room.settled ?? []).filter(t => t !== s.token) } } } };
        }
        case 'rename': inLobby(); mine(); return { to: { game: this.withSeat(seat, { name: cleanName(cmd.name) }) } };
        case 'token':
          inLobby(); if (!s) throw new TableError('no-seat');
          if (!screen && s.kind !== 'bot' && seat !== me) throw new TableError('other-seat');
          if (!Number.isInteger(cmd.token) || cmd.token < 0 || cmd.token >= MAX_PLAYERS || g.seats.some((o, i) => i !== seat && o.token === cmd.token && g.room.settled?.includes(cmd.token))) throw new TableError('token-taken');
          // First come, first served. Whoever was only handed this piece gets the one that comes free.
          return { to: { game: { ...g, seats: g.seats.map((o, i) => (i === seat ? { ...o, token: cmd.token } : o.token === cmd.token ? { ...o, token: s.token } : o)), room: { ...g.room, settled: [...(g.room.settled ?? []).filter(t => t !== s.token && t !== cmd.token), cmd.token] } } } };
        case 'design':
          hostOnly(); if (!this.hooks.designs.includes(cmd.id)) throw new TableError('unknown');
          return { to: { game: { ...g, design: cmd.id } } };
        case 'set': {
          hostOnly(); const pace = PACES.find(x => x === cmd.pace), trades = TRADES.find(x => x === cmd.trades); if (!pace && !trades) throw new TableError('unknown');
          return { to: { game: { ...g, room: { ...g.room, ...(pace && { pace }), ...(trades && { trades }) } } } };
        }
        case 'choose': {
          inLobby(); hostOnly(); if (cmd.on && g.seats.length < 2) throw new TableError('few-seats');
          return { to: { game: { ...g, room: { ...g.room, choosing: !!cmd.on } } } };
        }
        case 'start': inLobby(); hostOnly(); return this.begin(g);
        case 'restart': {
          if (!g.state) throw new TableError('not-started');
          hostOnly();
          return this.begin({ ...Table.blank(this.hooks.id(), g.code, g.design, g.screen, g.seats.map(x => ({ ...x, auto: false }))), room: anew(g.room) }, this.ended());
        }
        case 'lobby': {
          if (lobby) return null;
          hostOnly();
          return { to: { game: { ...Table.blank(this.hooks.id(), g.code, g.design, g.screen, g.seats.map(x => ({ ...x, auto: false }))), room: anew(g.room) }, replaced: this.ended() } };
        }
        case 'reopen': {
          inLobby(); hostOnly();
          const old = await this.hooks.find(String(cmd.id));
          if (!old?.state) throw new TableError('gone');
          return { to: { game: { ...upgrade(old), status: old.state.phase.k === 'over' ? 'finished' : 'playing', room: { ...now(g.room), flips: old.room?.flips ?? [] } }, replaced: g } };
        }
        default: throw new TableError('unknown');
      }
    });
  }
  /** The computer plays for anyone still missing, until they are back. */
  private resume(g: GameRecord) { this.absent = new Set(this.empty); return { to: { game: { ...g, room: now(g.room) } } }; }
  private ended(): GameRecord { return this.game.status === 'finished' ? this.game : { ...this.game, status: 'cancelled' }; }
  private begin(g: GameRecord, replaced?: GameRecord) {
    if (g.seats.length < 2) throw new TableError('few-seats');
    const seed = this.hooks.seed(), state = newGame(g.seats.length, seed);
    return { to: { game: { ...g, status: 'playing' as const, seed, start: state, state, moves: 0, room: now(g.room) }, replaced }, events: [{ e: 'turn' as const, p: state.turn }] };
  }
  private flipped = 0;
  /** Whose dice may be shaken by this phone (`by`), or by a big screen (null): the player about to roll, or nobody. */
  shaker(by: string | null) {
    const { state, seats, room, status } = this.game; if (!state || status !== 'playing' || room.paused || state.phase.k !== 'roll') return NOBODY;
    const p = actor(state); return (by === null ? seats[p]?.kind === 'screen' : this.seatOf(by) === p) ? p : NOBODY;
  }
  /** A person's roll. The throw counts, but so does a number that nobody outside the server knows beforehand, so a throw cannot be worked out. Both are saved with the move. */
  private fair(how?: Throw): Action { return { t: 'roll', luck: this.hooks.seed(), ...(how && { how: { speed: how.speed, turn: how.turn, spin: how.spin, held: how.held } }) }; }
  /** Since this move, players have only left an auction out of turn. That does not spoil a bid that was on its way. */ private since = Infinity;
  private play(p: number, a: Action, id: string) {
    const g = this.game, r = apply(g.state!, p, a), moves = g.moves + 1; if (a.t !== 'leave' || p === actor(g.state!)) this.since = moves;
    const game: GameRecord = { ...g, state: r.state, moves, status: r.state.phase.k === 'over' ? 'finished' : 'playing' };
    return { to: { game, act: { n: moves, id, p, a } }, events: r.events };
  }

  /** Playing for somebody who may come back: it never leaves an auction for them. */
  private steady(s: Seat, a: Action): Action { return a.t === 'leave' && s.kind !== 'bot' ? { t: 'pass' } : a; }

  /** Works out who is next and, when that is a computer player or someone who has gone, plays for them after a pause. */
  private schedule() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    const g = this.game;
    if (this.closed) return;
    if (this.busyUntil) { // a big screen that never answers must not hold up the table
      this.timer = setTimeout(() => { this.waiting.clear(); this.settle(); }, Math.max(0, this.busyUntil - Date.now()) + 5); return;
    }
    if (g.status === 'playing' && !g.room.paused && !this.hosts.size && !this.here.size) {
      this.timer = setTimeout(() => { this.timer = null; void this.change(() => (this.hosts.size || this.here.size || this.game !== g ? null : { to: { game: { ...g, room: now(g.room, 'left') } } })).catch(() => {}); }, this.pace.left); return;
    }
    if (!g.state || g.room.paused || this.deserted()) return;
    const p = actor(g.state), s = g.seats[p];
    if (!s) return;
    const away = this.away(s); if (!away) this.absent.delete(p);
    // The first time, wait for them. After that the computer keeps playing until they are back.
    const wait = s.kind === 'bot' || s.auto || this.absent.has(p) ? this.pace.think : away ? this.pace.away : 0;
    if (!wait) return;
    this.timer = setTimeout(() => {
      this.timer = null; if (away) this.absent.add(p);
      this.change(() => (this.game === g ? this.play(p, this.steady(s, decide(g.state!, s.skill)), this.hooks.id()) : null))
        .catch(e => { if (!this.closed) { console.error('Computer player failed', g.code, e); this.timer = setTimeout(() => this.schedule(), 5000); } });
    }, wait);
  }
  /** Finishes what is being saved, then stops. */
  async close() { await this.line; this.closed = true; if (this.timer) clearTimeout(this.timer); this.timer = null; }
}
export const errorCode = (e: unknown) => (e instanceof RuleError || e instanceof TableError ? e.code : null);
