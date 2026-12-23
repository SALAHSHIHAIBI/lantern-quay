import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import WebSocket from 'ws';
import { decide } from '../src/engine/bot.ts';
import { actor } from '../src/engine/engine.ts';
import { createApp, type Options } from '../src/server/app.ts';
import { Store, openEmbedded } from '../src/server/store.ts';
import type { ToClient, ToServer } from '../src/table/protocol.ts';
import type { Command, View } from '../src/table/table.ts';

class Link {
  ws: WebSocket; log: ToClient[] = []; view!: View; busy = false; private n = 0; private wake = () => {};
  constructor(port: number) {
    this.ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
    this.ws.on('message', raw => { const m = JSON.parse(String(raw)) as ToClient; this.log.push(m); if (m.m === 'view') { this.view = m.v; this.busy = m.busy; if (m.v.you < 0) this.send({ m: 'shown', seq: m.v.seq }); } this.wake(); });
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
  assert.equal(await a.cmd({ c: 'addBot', skill: 'sharp' }), 'ok'); assert.equal(await a.cmd({ c: 'token', seat: 0, token: 1 }), 'token-taken'); assert.equal(await a.cmd({ c: 'token', seat: 1, token: 5 }), 'other-seat'); assert.equal(await a.cmd({ c: 'token', seat: 0, token: 6 }), 'ok');
  assert.equal(await b.cmd({ c: 'start' }), 'ok');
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
  const s = await serve(), tv = await s.link(), a = await s.link(); const h = await host(tv); await join1(a, h.code, 'Ann'); await a.cmd({ c: 'addBot', skill: 'easy' }); await a.cmd({ c: 'start' });
  await tv.until(() => tv.view.game && actor(tv.view.game) === 0); assert.equal(await a.cmd({ c: 'act', seat: 0, a: { t: 'roll' }, moves: a.view.moves }), 'ok');
  assert.equal(await a.cmd({ c: 'restart' }), 'screen-only'); assert.equal(await tv.cmd({ c: 'restart' }), 'ok'); await tv.until(() => tv.view.moves <= 1);
  assert.equal(await tv.cmd({ c: 'lobby' }), 'ok'); assert.equal(tv.view.game, null); assert.equal(tv.view.seats.length, 2);
  tv.send({ m: 'recent' }); const { games } = await tv.get('recent'); assert.equal(games.length, 2); assert.ok(games.every(g => g.status === 'cancelled'));
  assert.equal(await tv.cmd({ c: 'reopen', id: games[1].id }), 'ok'); assert.ok(tv.view.moves >= 1 && tv.view.status === 'playing'); await a.until(() => a.view.you === 0 && a.view.game);
  assert.equal(await tv.cmd({ c: 'reopen', id: games[0].id }), 'started'); await s.app.close();
});
test('an absent player is played for, and comes back in control', async () => {
  const s = await serve(), tv = await s.link(); let a = await s.link(); const b = await s.link(), h = await host(tv), j = await join1(a, h.code, 'A'); await join1(b, h.code, 'B'); await b.cmd({ c: 'start' });
  a.ws.close(); await tv.until(() => !tv.view.seats[0].online);
  const play = async () => { const v = tv.view; if (actor(v.game!) === 1) await b.until(() => b.view.moves >= v.moves).then(() => b.cmd({ c: 'act', seat: 1, a: decide(v.game!), moves: v.moves })); else await tv.until(() => tv.view.moves > v.moves); };
  for (let i = 0; i < 12; i++) await play();
  a = await s.link(); await join1(a, h.code, '', { token: j.token }); assert.equal(a.view.seats[0].online, true); await s.app.close();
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
