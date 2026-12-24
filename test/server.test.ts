import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import WebSocket from 'ws';
import { decide } from '../src/engine/bot.ts';
import { actor, apply } from '../src/engine/engine.ts';
import type { Action } from '../src/engine/types.ts';
import { createApp, type Options } from '../src/server/app.ts';
import { Store, openEmbedded } from '../src/server/store.ts';
import type { ToClient, ToServer } from '../src/table/protocol.ts';
import type { Command, View } from '../src/table/table.ts';

class Link {
  ws: WebSocket; log: ToClient[] = []; view!: View; busy = false; slow = false; polite = true; knocks: { id: number }[] = []; private n = 0; private wake = () => {};
  constructor(port: number) {
    this.ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
    this.ws.on('message', raw => { const m = JSON.parse(String(raw)) as ToClient; this.log.push(m); if (m.m === 'view') { this.view = m.v; this.busy = m.busy; this.knocks = m.knocks; if (this.polite) for (const k of m.knocks) this.send({ m: 'admit', id: k.id, ok: true }); if (!this.slow) this.send({ m: 'shown', seq: m.v.seq }); } this.wake(); });
    this.ws.on('close', () => this.wake());
  }
  async open() { await new Promise(ok => this.ws.once('open', ok)); return this; }
  send(m: ToServer) { this.ws.send(JSON.stringify(m)); }
  async until<T>(f: () => T | undefined | false | null): Promise<T> {
    for (const end = Date.now() + 8000; ;) { const x = f(); if (x) return x; if (Date.now() > end) throw new Error('Timed out: ' + JSON.stringify(this.log.at(-1)).slice(0, 300)); await new Promise<void>(ok => { this.wake = ok; setTimeout(ok, 200); }); }
  }
  get<K extends ToClient['m']>(k: K) { return this.until(() => { const i = this.log.findIndex(m => m.m === k); return i >= 0 && (this.log.splice(i, 1)[0] as Extract<ToClient, { m: K }>); }); }
  /** Sends a command and gives back 'ok' or the reason it was refused. */
  async cmd(c: Command, id = `${Math.random()}`) { this.send({ m: 'cmd', id, c }); return this.until(() => { const i = this.log.findIndex(m => (m.m === 'ok' || m.m === 'error') && m.id === id); if (i < 0) return; const m = this.log.splice(i, 1)[0]; return m.m === 'error' ? m.code : 'ok'; }); }
}
const pace = { think: 1, cap: 300, blind: 1, away: 60 };
async function serve(folder?: string, x: Partial<Options> = {}) {
  const app = createApp({ store: new Store(await openEmbedded(folder)), publicDir: 'no-such-folder', base: 'http://test', version: '0', pace, limits: { messages: 2000 }, ...x });
  const port = await app.listen(0, '127.0.0.1');
  return { app, link: () => new Link(port).open(), url: `http://127.0.0.1:${port}` };
}
const host = async (l: Link, m: { code?: string; key?: string } = {}) => { l.send({ m: 'host', ...m }); const h = await l.get('hosted'); await l.until(() => l.view); return h; };
const join1 = async (l: Link, code: string, name: string, x: object = {}) => { l.send({ m: 'join', code, name, ...x }); const j = await l.get('joined'); await l.until(() => l.view?.you >= 0); return j; };

test('two phones and a computer player play, secrets stay on the server, and the game survives a restart of the server', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'saves-')); let s = await serve(folder);
  let tv = await s.link(), a = await s.link(), b = await s.link(); const h = await host(tv);
  assert.equal(h.url, `http://test/join/${h.code}`);
  const ja = await join1(a, h.code.toLowerCase(), '<Ann>'), jb = await join1(b, h.code, 'Ann');
  assert.deepEqual(b.view.seats.map(x => [x.name, x.token]), [['Ann', 0], ['Ann 2', 1]]);
  assert.equal(await a.cmd({ c: 'addBot', skill: 'sharp' }), 'ask-host'); assert.equal(await tv.cmd({ c: 'addBot', skill: 'sharp' }), 'ok'); assert.equal(await b.cmd({ c: 'token', seat: 1, token: 1 }), 'ok'); assert.equal(await a.cmd({ c: 'token', seat: 0, token: 1 }), 'token-taken'); assert.equal(await a.cmd({ c: 'token', seat: 1, token: 5 }), 'other-seat'); assert.equal(await a.cmd({ c: 'token', seat: 0, token: 6 }), 'ok');
  assert.equal(await b.cmd({ c: 'start' }), 'ask-host'); assert.equal(await tv.cmd({ c: 'start' }), 'ok'); await b.until(() => b.view.game);
  assert.ok(!JSON.stringify(b.log).includes('"key"')); assert.equal(b.view.game!.rng, 0); assert.deepEqual(b.view.game!.decks, [[], []]);
  const step = async () => {
    const v = await tv.until(() => tv.view.game && tv.view.moves >= Math.max(a.view.moves, b.view.moves) && actor(tv.view.game) < 2 && tv.view), p = actor(v.game!), me = [a, b][p];
    await me.until(() => me.view.moves >= v.moves); if (me.view.moves !== v.moves) return;
    const act = decide({ ...v.game!, offers: 9 }); const r = await me.cmd({ c: 'act', seat: p, a: act, moves: v.moves }); assert.equal(r, 'ok', JSON.stringify([act, v.game!.phase]));
  };
  for (let i = 0; i < 40; i++) await step();
  const before = (await tv.until(() => tv.view.moves >= Math.max(a.view.moves, b.view.moves) && actor(tv.view.game!) < 2 && tv.view));
  await s.app.close(); s = await serve(folder);
  tv = await s.link(); const again = await host(tv, { code: h.code, key: h.key }); assert.equal(again.code, h.code);
  assert.deepEqual([tv.view.moves, tv.view.game], [before.moves, before.game]); assert.equal(tv.view.seats[0].online, false);
  a = await s.link(); await join1(a, h.code, 'x', { token: ja.token, rejoin: true }); assert.equal(a.view.you, 0); assert.equal(a.view.seats[0].name, 'Ann');
  b = await s.link(); await join1(b, h.code, 'x', { token: jb.token }); assert.equal(b.view.you, 1);
  for (let i = 0; i < 10; i++) await step();
  await s.app.close(); rmSync(folder, { recursive: true, force: true });
});
test('a command sent twice counts once, and a press meant for an earlier moment does nothing', async () => {
  const s = await serve(), tv = await s.link(); const h = await host(tv);
  await tv.cmd({ c: 'addSeat', name: 'A', pad: -1 }); await tv.cmd({ c: 'addSeat', name: 'B', pad: -1 }); await tv.cmd({ c: 'start' });
  const p = tv.view.game!.turn, c = { c: 'act', seat: p, a: { t: 'roll' }, moves: 0 } as const;
  assert.equal(await tv.cmd(c, 'same'), 'ok'); const rng = tv.view.moves; assert.equal(await tv.cmd(c, 'same'), 'ok'); assert.equal(await tv.cmd(c, 'other'), 'ok'); assert.equal(tv.view.moves, rng);
  const thief = await s.link(); thief.send({ m: 'host', code: h.code, key: 'guess' }); assert.notEqual((await thief.get('hosted')).code, h.code);
  const phone = await s.link(); phone.send({ m: 'join', code: h.code, name: 'Late' }); assert.equal((await phone.get('error')).code, 'started');
  await s.app.close();
});
test('restart, back to the lobby, and picking an ended game up again', async () => {
  const s = await serve(), tv = await s.link(), a = await s.link(); const h = await host(tv); await join1(a, h.code, 'Ann'); await tv.cmd({ c: 'addBot', skill: 'easy' }); await tv.cmd({ c: 'start' });
  await tv.until(() => tv.view.game && actor(tv.view.game) === 0); assert.equal(await a.cmd({ c: 'act', seat: 0, a: { t: 'roll' }, moves: a.view.moves }), 'ok');
  assert.equal(await a.cmd({ c: 'restart' }), 'ask-host'); assert.equal(await tv.cmd({ c: 'restart' }), 'ok'); await tv.until(() => tv.view.moves <= 1);
  assert.equal(await tv.cmd({ c: 'lobby' }), 'ok'); assert.equal(tv.view.game, null); assert.equal(tv.view.seats.length, 2);
  tv.send({ m: 'recent' }); const { games } = await tv.get('recent'); assert.equal(games.length, 2); assert.ok(games.every(g => g.status === 'cancelled'));
  assert.equal(await tv.cmd({ c: 'reopen', id: games[1].id }), 'ok'); assert.ok(tv.view.moves >= 1 && tv.view.status === 'playing'); await a.until(() => a.view.you === 0 && a.view.game);
  assert.equal(await tv.cmd({ c: 'reopen', id: games[0].id }), 'started'); await s.app.close();
});
test('an absent player is played for, and comes back in control', async () => {
  const s = await serve(), tv = await s.link(); let a = await s.link(); const b = await s.link(), h = await host(tv), j = await join1(a, h.code, 'A'); await join1(b, h.code, 'B'); await tv.cmd({ c: 'start' });
  a.ws.close(); await tv.until(() => !tv.view.seats[0].online);
  const play = async () => { const v = tv.view; if (actor(v.game!) === 1) await b.until(() => b.view.moves >= v.moves).then(() => b.cmd({ c: 'act', seat: 1, a: decide(v.game!), moves: v.moves })); else await tv.until(() => tv.view.moves > v.moves); };
  for (let i = 0; i < 12; i++) await play();
  a = await s.link(); await join1(a, h.code, '', { token: j.token }); assert.equal(a.view.seats[0].online, true); await s.app.close();
});
test('friends on their own computers: each sees the board, plays one seat, and one slow computer holds nobody up', async () => {
  const s = await serve(undefined, { pace: { ...pace, cap: 60000, grace: 150, away: 60000 } }), a = await s.link(), b = await s.link(), tv = await s.link(), h = await host(tv);
  b.slow = true; await join1(a, h.code, 'Ann', { board: true }); await join1(b, h.code, 'Ben', { board: true }); assert.deepEqual(b.view.seats.map(x => x.board), [true, true]);
  assert.equal(await tv.cmd({ c: 'start' }), 'ok'); await a.until(() => a.view.game); const p = actor(a.view.game!), me = [a, b][p], other = [a, b][1 - p];
  assert.equal(await other.cmd({ c: 'act', seat: p, a: { t: 'roll' }, moves: 0 }), 'not-turn'); assert.equal(await me.cmd({ c: 'act', seat: p, a: { t: 'roll' }, moves: 0 }), 'ok');
  const t0 = Date.now(); await a.until(() => a.log.some(m => m.m === 'shown' && m.seq >= a.view.seq)); assert.ok(Date.now() - t0 < 2000);
  const w = await s.link(); w.send({ m: 'watch', code: h.code }); await w.until(() => w.view); assert.equal(w.view.you, -1); assert.equal(await w.cmd({ c: 'lobby' }), 'seat-first'); assert.equal(await w.cmd({ c: 'act', seat: p, a: { t: 'endTurn' }, moves: w.view.moves }), 'seat-first');
  // The one who opened the table leaves. The first player looks after it, until they are back.
  assert.equal(await a.cmd({ c: 'restart' }), 'ask-host'); tv.ws.close(); await a.until(() => a.view.host); assert.equal(b.view.host, false); assert.equal(await b.cmd({ c: 'restart' }), 'ask-host'); assert.equal(await a.cmd({ c: 'restart' }), 'ok');
  const tv2 = await s.link(); await host(tv2, { code: h.code, key: h.key }); await a.until(() => !a.view.host); await s.app.close();
});
test('a short code carries a seat to another device, once, and both then work', async () => {
  const s = await serve(), tv = await s.link(), a = await s.link(), h = await host(tv), j = await join1(a, h.code, 'Ann'); await tv.cmd({ c: 'addBot', skill: 'easy' }); await tv.cmd({ c: 'start' });
  a.send({ m: 'share', secret: 'wrong', name: '' }); assert.equal((await a.get('error')).code, 'bad-message');
  a.send({ m: 'share', secret: j.token, name: 'Ann' }); const { pass } = await a.get('shared'); assert.match(pass, /^\d{6}$/);
  const pc = await s.link(); pc.send({ m: 'use', pass }); const got = await pc.get('pass'); assert.deepEqual([got.code, got.secret, got.name, got.screen], [h.code, j.token, 'Ann', false]);
  pc.send({ m: 'use', pass }); assert.equal((await pc.get('error')).code, 'bad-pass'); await join1(pc, h.code, 'Ann', { token: got.secret, rejoin: true, board: true }); assert.equal(pc.view.you, 0);
  a.ws.close(); await tv.until(() => tv.view.seats[0].board); assert.equal(tv.view.seats[0].online, true);
  tv.send({ m: 'share', secret: h.key, name: '' }); const big = await s.link(); big.send({ m: 'use', pass: (await tv.get('shared')).pass }); const k = await big.get('pass'); assert.equal(k.screen, true); assert.equal((await host(big, { code: k.code, key: k.secret })).code, h.code); await s.app.close();
});
test('someone who lost their device gets their seat back only when the host says so', async () => {
  const s = await serve(undefined, { pace: { ...pace, away: 60000 } }), tv = await s.link(), a = await s.link(), b = await s.link(), h = await host(tv), j = await join1(a, h.code, 'Ann'); await join1(b, h.code, 'Ben'); await tv.cmd({ c: 'start' });
  tv.polite = false; const x = await s.link(); x.send({ m: 'join', code: h.code, name: 'Ann' }); assert.equal((await x.get('error')).code, 'started'); // she is still here
  a.ws.close(); await tv.until(() => !tv.view.seats[0].online); x.send({ m: 'join', code: h.code, name: 'ann' }); await x.get('knocking'); await tv.until(() => tv.knocks.length); assert.equal(b.knocks.length, 0);
  b.send({ m: 'admit', id: tv.knocks[0].id, ok: true }); assert.equal((await b.get('error')).code, 'screen-only'); tv.send({ m: 'admit', id: tv.knocks[0].id, ok: false }); assert.equal((await x.get('gone')).code, 'not-let-in');
  x.send({ m: 'join', code: h.code, name: 'Ann' }); await x.get('knocking'); await tv.until(() => tv.knocks.length); tv.send({ m: 'admit', id: tv.knocks[0].id, ok: true }); await x.get('joined'); await x.until(() => x.view?.you === 0);
  const old = await s.link(); old.send({ m: 'join', code: h.code, name: 'Ann', token: j.token, rejoin: true }); assert.equal((await old.get('gone')).code, 'seat-cleared');
  const y = await s.link(); y.send({ m: 'join', code: h.code, name: 'Ben' }); await y.get('error'); b.ws.close(); await tv.until(() => !tv.view.seats[1].online); y.send({ m: 'join', code: h.code, name: 'Ben' }); await y.get('knocking'); await tv.until(() => tv.knocks.length); y.ws.close(); await tv.until(() => !tv.knocks.length); await s.app.close();
});
test('players who share the big screen are played for when it goes, and take over when it is back', async () => {
  const s = await serve(), tv = await s.link(), a = await s.link(), h = await host(tv); await tv.cmd({ c: 'addSeat', name: 'Host', pad: -1 }); await join1(a, h.code, 'Ann', { board: true }); await tv.cmd({ c: 'start' }); tv.ws.close(); await a.until(() => !a.view.seats[0].online);
  for (let i = 0; i < 6; i++) { const v = a.view; if (actor(v.game!) === 1) await a.cmd({ c: 'act', seat: 1, a: decide(v.game!), moves: v.moves }); else await a.until(() => a.view.moves > v.moves); }
  const back = await s.link(); await host(back, { code: h.code, key: h.key }); assert.equal(back.view.seats[0].online, true); await s.app.close();
});
test('the code is enough before a game, the host can remove somebody, and in a running game a seat is only given by the host', async () => {
  const s = await serve(), tv = await s.link(), a = await s.link(), b = await s.link(), h = await host(tv); tv.polite = false;
  await join1(a, h.code, 'Ann'); await join1(b, h.code, 'Ben'); await tv.until(() => tv.view.seats.length === 2); assert.deepEqual(tv.view.seats.map(x => x.name), ['Ann', 'Ben']); assert.equal(tv.knocks.length, 0); assert.equal(a.view.host, false);
  assert.equal(await tv.cmd({ c: 'remove', seat: 1 }), 'ok'); await b.until(() => b.view.you < 0); await tv.cmd({ c: 'addBot', skill: 'easy' }); await tv.cmd({ c: 'start' });
  const c = await s.link(); c.send({ m: 'join', code: h.code, name: 'Eve' }); assert.equal((await c.get('error')).code, 'started');
  a.ws.close(); await tv.until(() => !tv.view.seats[0].online); c.send({ m: 'join', code: h.code, name: 'Ann' }); await c.get('knocking'); await tv.until(() => tv.knocks.length); assert.equal(tv.view.seats[0].online, false); tv.send({ m: 'admit', id: tv.knocks[0].id, ok: false }); assert.equal((await c.get('gone')).code, 'not-let-in'); await s.app.close();
});
test('everybody leaves: the game is paused, is listed for each of them, can be asked for, and goes on when all are back', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'saves-')), quick = { pace: { ...pace, left: 60, away: 60000 } }; let s = await serve(folder, quick), tv = await s.link(), a = await s.link(), b = await s.link(); const h = await host(tv), ja = await join1(a, h.code, 'Ann'), jb = await join1(b, h.code, 'Ben'); await tv.cmd({ c: 'start' });
  for (const l of [tv, a, b]) l.ws.close(); await new Promise(r => setTimeout(r, 500)); await s.app.close(); s = await serve(folder, quick);
  const x = await s.link(); x.send({ m: 'mine', list: [{ code: h.code, secret: h.key }, { code: h.code, secret: ja.token }, { code: h.code, secret: 'guess' }] }); const { games } = await x.get('mine');
  assert.deepEqual(games.map(g => [g.host, g.seat, g.status, g.paused]), [[true, -1, 'playing', true], [false, 0, 'playing', true]]);
  a = await s.link(); await join1(a, h.code, '', { token: ja.token, rejoin: true }); assert.equal(a.view.room.paused, 'left'); assert.equal(await a.cmd({ c: 'act', seat: 0, a: { t: 'roll' }, moves: 0 }), 'paused'); assert.equal(await a.cmd({ c: 'resume' }), 'ask-host');
  assert.equal(await a.cmd({ c: 'ask' }), 'ok'); assert.deepEqual([a.view.room.paused, a.view.room.asked], ['left', [0]]);
  tv = await s.link(); await host(tv, { code: h.code, key: h.key }); assert.deepEqual(tv.view.room.asked, [0]); assert.equal(tv.view.room.paused, 'left');
  b = await s.link(); await join1(b, h.code, '', { token: jb.token, rejoin: true }); await tv.until(() => !tv.view.room.paused);
  // The host can also pause, and go on without someone: the computer plays for them until they are back.
  assert.equal(await a.cmd({ c: 'pause' }), 'ask-host'); assert.equal(await tv.cmd({ c: 'pause' }), 'ok'); b.ws.close(); await tv.until(() => !tv.view.seats[1].online); assert.equal(tv.view.room.paused, 'host'); assert.equal(await tv.cmd({ c: 'resume' }), 'ok');
  for (let i = 0; i < 8; i++) { const v = tv.view; if (actor(v.game!) === 0) { await a.until(() => a.view.moves >= v.moves); await a.cmd({ c: 'act', seat: 0, a: decide(v.game!), moves: v.moves }); } else await tv.until(() => tv.view.moves > v.moves); }
  // Someone new may take the empty seat, if the host agrees.
  tv.polite = false; const z = await s.link(); z.send({ m: 'join', code: h.code, name: 'Zoe' }); await z.get('knocking'); await tv.until(() => tv.knocks.length); tv.send({ m: 'admit', id: tv.knocks[0].id, ok: true, seat: 0 }); assert.equal((await tv.get('error')).code, 'no-seat'); tv.send({ m: 'admit', id: tv.knocks[0].id, ok: true, seat: 1 }); await z.until(() => z.view?.you === 1); assert.equal(z.view.seats[1].name, 'Zoe');
  await s.app.close(); rmSync(folder, { recursive: true, force: true });
});
test('without the host, a paused game goes on when all the others ask, but never because of one of two players', async () => {
  const s = await serve(undefined, { pace: { ...pace, left: 60, away: 60000 } }); let tv = await s.link(), a = await s.link(), b = await s.link(); const h = await host(tv), ja = await join1(a, h.code, 'Ann'), jb = await join1(b, h.code, 'Ben'); await tv.cmd({ c: 'start' }); await tv.cmd({ c: 'pause' }); tv.ws.close(); await a.until(() => !a.view.led);
  await a.cmd({ c: 'ask' }); await b.until(() => b.view.room.asked.length); assert.equal(b.view.room.paused, 'host'); await b.cmd({ c: 'ask' }); await a.until(() => !a.view.room.paused); assert.ok(ja && jb);
  const tv2 = await s.link(), c = await s.link(), h2 = await host(tv2); await tv2.cmd({ c: 'addSeat', name: 'Host', pad: -1 }); await join1(c, h2.code, 'Cy'); await tv2.cmd({ c: 'start' }); await tv2.cmd({ c: 'pause' }); tv2.ws.close(); await c.until(() => !c.view.led); await c.cmd({ c: 'ask' }); assert.equal(c.view.room.paused, 'host'); await s.app.close();
});
test('wrong codes, floods and rubbish are turned away', async () => {
  const s = await serve(undefined, { limits: { wrongCodes: 2, newTables: 1, messages: 20 } }), l = await s.link();
  l.ws.send('{'); assert.equal((await l.get('error')).code, 'bad-message'); l.ws.send('null'); assert.equal((await l.get('error')).code, 'bad-message'); l.send({ m: 'cmd', id: '1', c: { c: 'start' } }); assert.equal((await l.get('error')).code, 'bad-message');
  for (let i = 0; i < 2; i++) { l.send({ m: 'join', code: i ? "x'--" : 'ZZZZ', name: '' }); assert.equal((await l.get('gone')).code, 'no-table'); }
  l.send({ m: 'join', code: 'ZZZZ', name: '' }); assert.equal((await l.get('error')).code, 'slow-down');
  await host(l); const two = await s.link(); two.send({ m: 'host' }); assert.equal((await two.get('error')).code, 'slow-down');
  assert.equal(await l.cmd({ c: 'nonsense' } as never), 'unknown'); assert.equal(await l.cmd({ c: 'design', id: '../x' }), 'unknown');
  for (let i = 0; i < 40; i++) l.send({ m: 'recent' }); await l.until(() => l.ws.readyState === 3);
  assert.deepEqual(await (await fetch(s.url + '/health')).json(), { ok: true, version: '0' }); assert.equal((await fetch(s.url + '/..%2f..%2fpackage.json')).status, 404); await s.app.close();
});
test('surrender: a player for themselves, the host for someone who left, and nobody for anybody else', async () => {
  const s = await serve(undefined, { pace: { ...pace, away: 60000 } }), tv = await s.link(), l = [await s.link(), await s.link(), await s.link()], h = await host(tv); for (const [i, x] of l.entries()) await join1(x, h.code, `P${i}`);
  await tv.cmd({ c: 'start' }); await l[0].until(() => l[0].view.game); assert.equal(await l[0].cmd({ c: 'surrender', seat: 1 }), 'other-seat'); assert.equal(await l[0].cmd({ c: 'act', seat: 1, a: { t: 'surrender' }, moves: 0 }), 'ok'); await tv.until(() => tv.view.game!.players[0].out); assert.equal(tv.view.game!.players[1].out, false);
  l[1].ws.close(); await tv.until(() => !tv.view.seats[1].online); assert.equal(await tv.cmd({ c: 'surrender', seat: 1 }), 'ok'); await tv.until(() => tv.view.status === 'finished'); assert.deepEqual(tv.view.game!.phase, { k: 'over', winner: 2 }); await s.app.close();
});
test('only the host sets the pace and how trades are shown, and starting, pausing and a restart of the server keep it', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'saves-')); let s = await serve(folder), tv = await s.link(); const a = await s.link(), h = await host(tv); await join1(a, h.code, 'Ann'); await tv.cmd({ c: 'addSeat', name: 'Host', pad: -1 });
  assert.equal(await a.cmd({ c: 'set', pace: 'fast' }), 'ask-host'); assert.equal(await tv.cmd({ c: 'set', pace: 'warp' as 'fast' }), 'unknown'); assert.equal(await tv.cmd({ c: 'set', pace: 'fast' }), 'ok'); assert.equal(await tv.cmd({ c: 'set', trades: 'side' }), 'ok');
  const kept = (v: View) => assert.deepEqual([v.room.pace, v.room.trades], ['fast', 'side']); assert.equal(await tv.cmd({ c: 'start' }), 'ok'); await a.until(() => a.view.game); kept(a.view);
  await tv.cmd({ c: 'pause' }); await a.until(() => a.view.room.paused); kept(a.view); await tv.cmd({ c: 'resume' }); await a.until(() => !a.view.room.paused); kept(a.view); await tv.cmd({ c: 'restart' }); kept(tv.view);
  await s.app.close(); s = await serve(folder); tv = await s.link(); await host(tv, { code: h.code, key: h.key }); kept(tv.view); await s.app.close(); rmSync(folder, { recursive: true, force: true });
});
test('a throw: everyone sees the dice being shaken and thrown, only by whoever rolls, and nobody can choose their luck', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'saves-')), store = new Store(await openEmbedded(folder)); const s = await serve(undefined, { store }), tv = await s.link(), a = await s.link(), b = await s.link(), h = await host(tv); await join1(a, h.code, 'Ann'); await join1(b, h.code, 'Ben'); await tv.cmd({ c: 'start' });
  await a.until(() => a.view.game); await b.until(() => b.view.game); const p = a.view.game!.turn, [me, other] = p ? [b, a] : [a, b];
  other.send({ m: 'hold', n: 90, x: 0, y: 0 }); tv.send({ m: 'hold', n: 80, x: 0, y: 0 }); me.send({ m: 'hold', n: 250, x: -40.4, y: 'far' as unknown as number }); assert.deepEqual(await tv.get('hold'), { m: 'hold', p, n: 100, x: -40, y: 0 }); assert.ok(!tv.log.some(m => m.m === 'hold'));
  const how = { speed: 70, turn: 20, spin: -5, held: 900 }; assert.equal(await me.cmd({ c: 'act', seat: p, a: { t: 'roll', how: { ...how, speed: 900 } }, moves: 0 }), 'unknown');
  assert.equal(await me.cmd({ c: 'act', seat: p, a: { t: 'roll', how: { ...how, extra: 'x' } as typeof how, luck: 1 }, moves: 0 }), 'ok'); const e = await tv.until(() => tv.log.flatMap(m => (m.m === 'view' ? m.v.events : [])).find(x => x.e === 'dice')); assert.deepEqual((e as { how: object }).how, how); assert.ok(!JSON.stringify(tv.log).includes('luck'));
  // The move is saved with the throw and the luck, so the game can be played again exactly.
  const g = (await store.table(h.code))!.game, [act] = await store.actions(g.id), saved = act.action as Extract<Action, { t: 'roll' }>; assert.deepEqual(saved.how, how); assert.ok(saved.luck! > 1); assert.deepEqual(apply(g.start!, act.seat, saved).state.dice, g.state!.dice);
  await s.app.close(); rmSync(folder, { recursive: true, force: true });
});
test('an auction: a player leaves before it is their go, that does not spoil a bid on its way, and nobody asks them again', async () => {
  const s = await serve(), tv = await s.link(), a = await s.link(), b = await s.link(), c = await s.link(), h = await host(tv), all = [a, b, c]; for (const [i, l] of all.entries()) await join1(l, h.code, 'ABC'[i]); await tv.cmd({ c: 'start' }); await c.until(() => c.view.game);
  const now = async () => { const v = await tv.until(() => all.every(l => l.view.moves === tv.view.moves) && tv.view); return { v, p: actor(v.game!), me: all[actor(v.game!)] }; }, act = (l: Link, a: Action, moves = l.view.moves) => l.cmd({ c: 'act', seat: all.indexOf(l), a, moves });
  for (let k = 0; ; k++) { const { v, me } = await now(), ph = v.game!.phase.k; assert.ok(k < 200); if (ph === 'auction') break; assert.equal(await act(me, ph === 'buy' ? { t: 'decline' } : decide({ ...v.game!, offers: 9 })), 'ok'); }
  const { v, p, me } = await now(), other = all[(p + 1) % 3], third = all[(p + 2) % 3]; assert.equal(await act(other, { t: 'pass' }), 'not-turn'); assert.equal(await act(other, { t: 'leave' }), 'ok');
  assert.equal(await act(me, { t: 'bid', amount: 10 }, v.moves), 'ok'); await third.until(() => { const ph = third.view.game!.phase; return ph.k === 'auction' && ph.bid === 10; }); const n = await now(); assert.equal(n.me, third, 'whoever left is passed over'); assert.equal(await act(me, { t: 'leave' }), 'leading'); assert.equal(await act(other, { t: 'leave' }), 'out-of-auction');
  // A bid that somebody else has already beaten is still too old.
  assert.equal(await act(third, { t: 'bid', amount: 20 }), 'ok'); await now(); const moves = tv.view.moves; assert.equal(await act(me, { t: 'pass' }, v.moves), 'ok'); assert.equal(tv.view.moves, moves); await s.app.close();
});
test('pieces: the first to settle on one has it, and whoever was only handed it gets the one that comes free', async () => {
  const s = await serve(), tv = await s.link(), a = await s.link(), b = await s.link(), h = await host(tv); await join1(a, h.code, 'Ann'); await join1(b, h.code, 'Ben'); await tv.cmd({ c: 'addBot', skill: 'easy' }); const have = () => tv.view.seats.map(x => x.token);
  assert.deepEqual(have(), [0, 1, 2]); assert.equal(await b.cmd({ c: 'token', seat: 1, token: 0 }), 'ok'); assert.deepEqual(have(), [1, 0, 2]); assert.deepEqual(tv.view.room.settled, [0]);
  assert.equal(await a.cmd({ c: 'token', seat: 0, token: 0 }), 'token-taken'); assert.equal(await a.cmd({ c: 'token', seat: 0, token: 2 }), 'ok'); assert.deepEqual(have(), [2, 0, 1]);
  assert.equal(await b.cmd({ c: 'token', seat: 1, token: 5 }), 'ok'); assert.deepEqual([...tv.view.room.settled!].sort(), [2, 5]); assert.equal(await b.cmd({ c: 'token', seat: 1, token: 8 }), 'token-taken'); assert.equal(await b.cmd({ c: 'token', seat: 0, token: 7 }), 'other-seat');
  assert.equal(await b.cmd({ c: 'remove', seat: 1 }), 'ok'); assert.deepEqual(tv.view.room.settled, [2]); await tv.cmd({ c: 'start' }); assert.deepEqual(tv.view.room.settled, [2]); await s.app.close();
});
test('joining and choosing are two steps, and the host goes from one to the other', async () => {
  const s = await serve(), tv = await s.link(), a = await s.link(), h = await host(tv); await join1(a, h.code, 'Ann'); assert.equal(await tv.cmd({ c: 'choose', on: true }), 'few-seats');
  await tv.cmd({ c: 'addBot', skill: 'easy' }); assert.equal(await a.cmd({ c: 'choose', on: true }), 'ask-host'); assert.equal(await tv.cmd({ c: 'choose', on: true }), 'ok'); await a.until(() => a.view.room.choosing); await a.cmd({ c: 'token', seat: 0, token: 5 });
  assert.equal(await tv.cmd({ c: 'choose', on: false }), 'ok'); await a.until(() => !a.view.room.choosing); assert.deepEqual(tv.view.room.settled, [5]); const b = await s.link(); await join1(b, h.code, 'Ben'); await tv.cmd({ c: 'choose', on: true }); assert.equal(await tv.cmd({ c: 'start' }), 'ok');
  await a.until(() => a.view.game); assert.equal(!!a.view.room.choosing, false); assert.equal(await tv.cmd({ c: 'choose', on: true }), 'started'); await tv.cmd({ c: 'lobby' }); await a.until(() => !a.view.game); assert.equal(!!a.view.room.choosing, false); await s.app.close();
});
test('throwing the board over is only for show: three times each, never for somebody else, and a new game starts from none', async () => {
  const s = await serve(), tv = await s.link(), a = await s.link(), h = await host(tv); await join1(a, h.code, 'Ann'); await tv.cmd({ c: 'addSeat', name: 'Host', pad: -1 }); assert.equal(await a.cmd({ c: 'flip', seat: 0 }), 'ok'); assert.equal(tv.view.room.flips, undefined, 'there is no board to throw yet');
  await tv.cmd({ c: 'start' }); await a.until(() => a.view.game); const game = JSON.stringify(tv.view.game), real = Date.now; let ahead = 0; Date.now = () => real() + ahead;
  try {
    assert.equal(await a.cmd({ c: 'flip', seat: 1 }), 'ok'); await tv.until(() => tv.view.room.flips); assert.deepEqual(tv.view.room.flips, [1, 0], 'a phone only ever flips for its own seat'); assert.equal(await tv.cmd({ c: 'flip', seat: 0 }), 'other-seat'); assert.equal(await tv.cmd({ c: 'flip', seat: 7 }), 'no-seat');
    await tv.cmd({ c: 'flip', seat: 1 }); assert.deepEqual(tv.view.room.flips, [1, 0], 'one at a time');
    for (const want of [[2, 0], [3, 0], [3, 0]]) { ahead += 6000; await a.cmd({ c: 'flip', seat: 0 }); await tv.cmd({ c: 'pause' }); await tv.cmd({ c: 'resume' }); assert.deepEqual(tv.view.room.flips, want); }
    ahead += 6000; await tv.cmd({ c: 'pause' }); await tv.cmd({ c: 'flip', seat: 1 }); assert.deepEqual(tv.view.room.flips, [3, 0], 'not while the game waits'); await tv.cmd({ c: 'resume' });
  } finally { Date.now = real; }
  assert.equal(JSON.stringify(tv.view.game), game); assert.equal(tv.view.moves, 0); await tv.cmd({ c: 'restart' }); assert.equal(tv.view.room.flips, undefined); await s.app.close();
});
