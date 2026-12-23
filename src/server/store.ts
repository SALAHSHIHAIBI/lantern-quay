// Saved games. The same SQL runs on PostgreSQL online and on PGlite inside the desktop program and in tests.
import type { State } from '../engine/types.ts';
import type { RecentGame } from '../table/protocol.ts';
import type { Change, GameRecord } from '../table/table.ts';

export interface Db {
  query(sql: string, params?: unknown[]): Promise<{ rows: any[] }>;
  transaction<T>(fn: (q: Db['query']) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}
export async function openPostgres(): Promise<Db> {
  // Connection details come from the standard PG* environment variables.
  const { default: pg } = await import('pg');
  const pool = new pg.Pool({ max: 8, connectionTimeoutMillis: 5000 });
  pool.on('error', e => console.error('Database connection lost', e.message));
  return {
    query: (sql, params) => pool.query(sql, params),
    async transaction(fn) {
      const c = await pool.connect();
      try { await c.query('begin'); const r = await fn((sql, params) => c.query(sql, params)); await c.query('commit'); c.release(); return r; }
      catch (e) { await c.query('rollback').then(() => c.release(), () => c.release(true)); throw e; }
    },
    close: () => pool.end(),
  };
}
/** A PostgreSQL inside this process, kept in a folder. With no folder, it lives in memory. */
export async function openEmbedded(folder?: string): Promise<Db> {
  const { PGlite } = await import('@electric-sql/pglite');
  const db = await PGlite.create(folder);
  return {
    query: (sql, params) => db.query(sql, params),
    transaction: fn => db.transaction(tx => fn((sql, params) => tx.query(sql, params))) as Promise<any>,
    close: () => db.close(),
  };
}

/** Only ever add to the end of this list, and only add things, so that the previous release still works if it has to come back. */
const MIGRATIONS = [`
  create table games (
    id uuid primary key, code text not null, current boolean not null, status text not null, design text not null, screen_key text not null,
    seed bigint not null, start_state jsonb, state jsonb, moves integer not null, format integer not null,
    created_at timestamptz not null, played_at timestamptz not null, ended_at timestamptz);
  create unique index games_current on games (code) where current;
  create index games_code on games (code);
  create table players (
    game_id uuid not null references games on delete cascade, seat integer not null, name text not null, kind text not null, skill text not null,
    seat_key text not null, token integer not null, auto boolean not null, pad integer not null, primary key (game_id, seat));
  create table actions (
    game_id uuid not null references games on delete cascade, n integer not null, action_id text not null, seat integer not null,
    action jsonb not null, at timestamptz not null, primary key (game_id, n));
`, 'alter table games add column room jsonb'];
const HOUR = 3600e3, DAY = 24 * HOUR, IDLE = 10 * 60e3;
export const KEEP = { unfinished: 7 * DAY, ended: DAY };

export class Store {
  private db: Db;
  constructor(db: Db) { this.db = db; }
  async init() {
    await this.db.query('create table if not exists schema_version (version integer not null)');
    await this.db.transaction(async q => {
      await q('lock table schema_version');
      const at = (await q('select version from schema_version')).rows[0]?.version ?? 0;
      for (const step of MIGRATIONS.slice(at)) for (const sql of step.split(';').map(x => x.trim()).filter(Boolean)) await q(sql);
      if (!at) await q('insert into schema_version values ($1)', [MIGRATIONS.length]);
      else if (at < MIGRATIONS.length) await q('update schema_version set version = $1', [MIGRATIONS.length]);
    });
  }
  /** Writes a change completely or not at all. */
  async save({ game: g, act, replaced }: Change, now = new Date()) {
    await this.db.transaction(async q => {
      if (replaced?.state) await q('update games set current = false, status = $2, ended_at = coalesce(ended_at, $3) where id = $1', [replaced.id, replaced.status, now]);
      else if (replaced) await q('delete from games where id = $1', [replaced.id]); // an empty lobby is not worth keeping
      const ended = g.status === 'finished' ? now : null, state = g.state && JSON.stringify(g.state);
      if (act) {
        await q('update games set state = $2, moves = $3, status = $4, played_at = $5, ended_at = $6 where id = $1', [g.id, state, g.moves, g.status, now, ended]);
        await q('insert into actions values ($1, $2, $3, $4, $5, $6)', [g.id, act.n, act.id, act.p, JSON.stringify(act.a), now]);
        return;
      }
      await q(`insert into games values ($1, $2, true, $3, $4, $5, $6, $7, $8, $9, $10, $11, $11, $12, $13)
        on conflict (id) do update set current = true, status = $3, design = $4, seed = $6, start_state = $7, state = $8, moves = $9, format = $10, played_at = $11, room = $13,
          ended_at = case when $3 = 'finished' then games.ended_at end`,
      [g.id, g.code, g.status, g.design, g.screen, g.seed, g.start && JSON.stringify(g.start), state, g.moves, g.format, now, ended, JSON.stringify(g.room)]);
      await q('delete from players where game_id = $1', [g.id]);
      for (const [i, s] of g.seats.entries()) await q('insert into players values ($1, $2, $3, $4, $5, $6, $7, $8, $9)', [g.id, i, s.name, s.kind, s.skill, s.key, s.token, s.auto, s.pad]);
    });
  }
  private async read(where: string, params: unknown[]): Promise<GameRecord | null> {
    const g = (await this.db.query(`select * from games where ${where}`, params)).rows[0];
    if (!g) return null;
    const { rows } = await this.db.query('select * from players where game_id = $1 order by seat', [g.id]);
    return {
      id: g.id, code: g.code, status: g.status, design: g.design, screen: g.screen_key, seed: Number(g.seed), start: g.start_state as State | null, state: g.state as State | null, moves: g.moves, format: g.format,
      // A game nobody has touched for a while waits for its players, also when the server was restarted in between.
      room: g.room?.paused ? g.room : { ...g.room, paused: g.status === 'playing' && Date.now() - new Date(g.played_at).getTime() > IDLE ? 'left' : '', asked: [] },
      seats: rows.map(p => ({ name: p.name, kind: p.kind, skill: p.skill, key: p.seat_key, token: p.token, auto: p.auto, pad: p.pad })),
    };
  }
  /** The game a table is showing now, with the ids of its latest actions so that a repeated send stays harmless across a restart. */
  async table(code: string): Promise<{ game: GameRecord; done: string[] } | null> {
    const game = await this.read('code = $1 and current', [code]);
    if (!game) return null;
    const { rows } = await this.db.query('select action_id from actions where game_id = $1 order by n desc limit 100', [game.id]);
    return { game, done: rows.map(r => r.action_id).reverse() };
  }
  ended(code: string, id: string) { return /^[0-9a-f-]{36}$/.test(id) ? this.read('id = $1 and code = $2 and not current', [id, code]) : Promise.resolve(null); }
  async codeTaken(code: string) { return (await this.db.query('select 1 from games where code = $1 limit 1', [code])).rows.length > 0; }
  /** Games that ended at this table and can still be picked up again. */
  async recent(code: string): Promise<RecentGame[]> {
    const { rows } = await this.db.query('select id, status, ended_at, (state->>\'round\')::int as round from games where code = $1 and not current order by ended_at desc limit 5', [code]);
    return Promise.all(rows.map(async g => {
      const seats = (await this.db.query('select name, kind, token from players where game_id = $1 order by seat', [g.id])).rows;
      return { id: g.id, status: g.status, round: g.round, ended: new Date(g.ended_at).toISOString(), seats };
    }));
  }
  /** Removes games past their time: a day after they ended, or a week after they were last played. */
  async sweep(now = Date.now()): Promise<number> {
    const { rows } = await this.db.query('delete from games where (ended_at is not null and ended_at < $1) or (ended_at is null and played_at < $2) returning id',
      [new Date(now - KEEP.ended), new Date(now - KEEP.unfinished)]);
    return rows.length;
  }
  async actions(id: string) { return (await this.db.query('select n, seat, action from actions where game_id = $1 order by n', [id])).rows as { n: number; seat: number; action: unknown }[]; }
  async healthy() { try { await this.db.query('select 1'); return true; } catch { return false; } }
  close() { return this.db.close(); }
}
