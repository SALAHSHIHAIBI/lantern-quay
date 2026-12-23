// Saved games, checked on the database inside this process and, when TEST_PGDATABASE is set, on a real PostgreSQL as well.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { decide } from '../src/engine/bot.ts';
import { actor, apply, newGame } from '../src/engine/engine.ts';
import type { Action, State } from '../src/engine/types.ts';
import { KEEP, Store, openEmbedded, openPostgres, type Db } from '../src/server/store.ts';
import { FORMAT, type GameRecord, type Seat } from '../src/table/table.ts';

const kinds: [string, () => Promise<Db>][] = [['embedded', () => openEmbedded()]];
if (process.env.TEST_PGDATABASE) kinds.push(['PostgreSQL', async () => {
  process.env.PGDATABASE = process.env.TEST_PGDATABASE; const db = await openPostgres();
  await db.query('drop table if exists actions, players, games, schema_version'); return db;
}]);
const seat = (name: string, token: number): Seat => ({ name, kind: 'phone', skill: 'steady', key: 'k' + token, token, auto: false, pad: -1 });
const game = (x: Partial<GameRecord> = {}): GameRecord => {
  const state = newGame(2, 5);
  return { id: randomUUID(), code: 'BCDF', status: 'playing', design: 'classic', screen: 's', seats: [seat('Ann', 0), seat('Bob', 3)], seed: 4294967295, start: state, state, moves: 0, format: FORMAT, room: { paused: '', asked: [] }, ...x };
};
const T = Date.now(), at = (ms: number) => new Date(T + ms);

for (const [name, open] of kinds) {
  test(`${name}: a whole game is saved move by move, reads back exactly, and replays to the same state`, async () => {
    const st = new Store(await open()); await st.init(); await st.init();
    let g = game(); await st.save({ game: g });
    for (let n = 1; n <= 150 && g.state!.phase.k !== 'over'; n++) {
      const p = actor(g.state!), a = decide(g.state!); g = { ...g, state: apply(g.state!, p, a).state, moves: n };
      await st.save({ game: g, act: { n, id: `a${n}`, p, a } });
    }
    const back = (await st.table('BCDF'))!; assert.deepEqual(back.game, g); assert.equal(back.done.length, 100); assert.equal(back.done.at(-1), 'a150');
    const log = await st.actions(g.id); assert.deepEqual(log.reduce<State>((s, x) => apply(s, x.seat, x.action as Action).state, back.game.start!), g.state);
    await assert.rejects(st.save({ game: { ...g, moves: 1 }, act: { n: 1, id: 'x', p: 0, a: { t: 'roll' } } })); assert.equal((await st.table('BCDF'))!.game.moves, 150, 'a failed save leaves nothing behind');
    await st.close();
  });
  test(`${name}: a restart keeps the old game for a day, and it can be reopened`, async () => {
    const st = new Store(await open()); await st.init();
    const old = game({ moves: 4 }), fresh = game(); await st.save({ game: old }, at(0)); await st.save({ game: fresh, replaced: { ...old, status: 'cancelled' } }, at(1));
    assert.equal((await st.table('BCDF'))!.game.id, fresh.id); const [r] = await st.recent('BCDF'); assert.deepEqual([r.id, r.status, r.seats.map(s => s.name)], [old.id, 'cancelled', ['Ann', 'Bob']]);
    assert.equal(await st.ended('XXXX', old.id), null, 'only from its own table'); assert.equal(await st.ended('BCDF', "' or 1=1"), null);
    const lobby = game({ status: 'lobby', state: null, start: null }); await st.save({ game: lobby, replaced: { ...fresh, status: 'cancelled' } }, at(2));
    await st.save({ game: { ...(await st.ended('BCDF', old.id))!, status: 'playing' }, replaced: lobby }, at(3));
    assert.equal((await st.table('BCDF'))!.game.moves, 4); assert.deepEqual((await st.recent('BCDF')).map(x => x.id), [fresh.id]);
    await st.close();
  });
  test(`${name}: games are cleared a day after they end or a week after they were last played, not before`, async () => {
    const st = new Store(await open()); await st.init();
    const left = async () => (await Promise.all(['LLLL', 'PPPP', 'FFFF', 'CCCC'].map(async c => [c, await st.codeTaken(c)] as const))).filter(x => x[1]).map(x => x[0]).join(' ');
    await st.save({ game: game({ code: 'LLLL', status: 'lobby', state: null, start: null }) }, at(0)); await st.save({ game: game({ code: 'PPPP' }) }, at(0));
    const f = game({ code: 'FFFF' }); await st.save({ game: f }, at(-9e8)); await st.save({ game: { ...f, status: 'finished', moves: 1 }, act: { n: 1, id: 'z', p: 0, a: { t: 'roll' } } }, at(0));
    const c = game({ code: 'CCCC' }); await st.save({ game: c }, at(-9e8)); await st.save({ game: game({ code: 'CCCC' }), replaced: { ...c, status: 'cancelled' } }, at(0));
    assert.equal(await st.sweep(T + KEEP.ended - 1000), 0); assert.equal((await st.recent('CCCC')).length, 1);
    assert.equal(await st.sweep(T + KEEP.ended + 1000), 2); assert.equal((await st.recent('CCCC')).length, 0); assert.equal(await left(), 'LLLL PPPP CCCC');
    assert.equal(await st.sweep(T + KEEP.unfinished - 1000), 0); assert.equal(await st.sweep(T + KEEP.unfinished + 1000), 3); assert.equal(await left(), '');
    await st.close();
  });
}
