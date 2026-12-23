// Serves the pages and carries messages between big screens, phones and their tables.
import { createHash, randomBytes, randomInt, randomUUID } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { createServer, type IncomingMessage } from 'node:http';
import { extname, join, relative, sep } from 'node:path';
import { WebSocketServer, type WebSocket } from 'ws';
import type { MyGame, ToClient, ToServer } from '../table/protocol.ts';
import { PACE, Table, TableError, errorCode, upgrade } from '../table/table.ts';
import { Limiter } from './limits.ts';
import type { Store } from './store.ts';

export interface Options {
  store: Store; publicDir: string; base: string; version: string;
  /** Behind Cloudflare the visitor's address arrives in a header. Only trust it there. */
  proxied?: boolean;
  pace?: Partial<typeof PACE>;
  limits?: Partial<typeof LIMITS>;
}
export const LIMITS = { tables: 500, perAddress: 60, newTables: 30, wrongCodes: 40, messages: 60 };
const MINUTE = 60e3, UNLOAD = 5 * MINUTE, BEAT = 20e3, PASS = 5 * MINUTE;
const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.mp3': 'audio/mpeg',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.glb': 'model/gltf-binary', '.woff2': 'font/woff2', '.wasm': 'application/wasm', '.txt': 'text/plain; charset=utf-8',
};
const HEADERS = {
  'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'x-frame-options': 'SAMEORIGIN',
  'content-security-policy': "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self' ws: wss: data: blob:; frame-ancestors 'self'",
};
const scramble = (secret: string) => createHash('sha256').update(secret).digest('hex');
const secret = () => randomBytes(16).toString('hex');

interface Knock { c: Client; key: string; token: string; name: string; seat: number; board: boolean }
interface Client { ws: WebSocket; n: number; address: string; open: Open | null; key: string; screen: boolean; alive: boolean; line: Promise<unknown> }
interface Open { code: string; table: Table; clients: Set<Client>; knocks: Map<number, Knock>; used: number }

export function createApp(o: Options) {
  const { store } = o, limits = { ...LIMITS, ...o.limits };
  const files = new Map<string, { body: Buffer; type: string; tag: string; hashed: boolean }>();
  if (existsSync(o.publicDir)) for (const f of readdirSync(o.publicDir, { recursive: true, withFileTypes: true })) if (f.isFile()) {
    const full = join(f.parentPath, f.name), path = '/' + relative(o.publicDir, full).split(sep).join('/'), body = readFileSync(full);
    files.set(path, { body, type: TYPES[extname(f.name)] ?? 'application/octet-stream', tag: `"${createHash('sha256').update(body).digest('base64url').slice(0, 20)}"`, hashed: /-[A-Z0-9]{8}\.\w+$/.test(f.name) });
  }
  // The build lists the designs it packed, so a new design needs no change here.
  const designs: string[] = JSON.parse(files.get('/designs.json')?.body.toString() ?? '["classic"]');

  const tables = new Map<string, Promise<Open | null>>();
  const opened = new Limiter(limits.newTables, 60 * MINUTE), wrong = new Limiter(limits.wrongCodes, 10 * MINUTE), lines = new Map<string, number>();
  const send = (c: Client, msg: ToClient) => { if (c.ws.readyState === 1) c.ws.send(JSON.stringify(msg)); };
  const view = (t: Open, c: Client, events: Parameters<Table['view']>[0] = []) => {
    const v = t.table.view(events, c.screen ? -1 : t.table.seatOf(c.key), c.screen);
    send(c, { m: 'view', v, busy: t.table.busy, knocks: v.host ? [...t.knocks].map(([id, k]) => ({ id, name: k.name, seat: k.seat })) : [] });
  };
  /** Short codes that carry a seat to another device. They are only kept in memory, work once, and last five minutes. */
  const passes = new Map<string, { code: string; screen: boolean; secret: string; name: string; from: number; until: number }>();
  const byCode = (code: string) => (/^[A-Z]{4}$/.test(code) ? load(code) : Promise.resolve(null));
  async function sit(c: Client, at: Open, token: string, name: string, board: boolean) {
    c.open = at; c.key = scramble(token); at.clients.add(c);
    send(c, { m: 'joined', token, code: at.code, version: o.version });
    try { await at.table.join(name, c.key); } catch (e) { at.clients.delete(c); c.open = null; throw e; }
    if (board && c.ws.readyState === 1) at.table.screen(c.n, true, c.key);
  }
  /** The tables these keys still open. */
  async function mine(list: { code: string; secret: string }[]): Promise<MyGame[]> {
    const all = await Promise.all(list.map(async x => {
      const code = String(x?.code), key = scramble(String(x?.secret)); if (!/^[A-Z]{4}$/.test(code)) return null;
      const t = await tables.get(code)?.catch(() => null), g = t?.table.game ?? (await store.table(code))?.game; if (!g) return null;
      const seat = g.seats.findIndex(s => s.key === key), host = g.screen === key; if (!host && seat < 0) return null;
      return { code, host, seat, status: g.status, paused: !!g.room.paused || !t, round: g.state?.round ?? 0, seats: g.seats.map(s => ({ name: s.name, token: s.token })), here: t ? g.seats.filter((s, i) => s.kind !== 'bot' && !t.table.empty.includes(i)).length : 0 };
    }));
    return all.filter(x => x !== null);
  }
  /** Takes back a request to come in. */
  function unknock(c: Client) { for (const p of tables.values()) void p.then(t => { if (t?.knocks.delete(c.n)) for (const x of t.clients) view(t, x); }, () => {}); }

  function attach(code: string, game: Table['game'], done: string[] = []): Open {
    const t: Open = { code, clients: new Set(), knocks: new Map(), used: Date.now() } as Open;
    t.table = new Table(upgrade(game), {
      save: async c => {
        try { await store.save(c); }
        // What is in memory may now differ from what is saved. Drop it, and everyone reconnects to the saved game.
        catch (e) { drop(t); throw e; }
      },
      find: id => store.ended(code, id),
      changed: events => { t.used = Date.now(); for (const c of t.clients) view(t, c, events); },
      shown: seq => { for (const c of t.clients) if (!c.screen) send(c, { m: 'shown', seq }); },
      designs, seed: () => randomInt(2 ** 32), id: randomUUID,
    }, done, o.pace);
    return t;
  }
  function drop(t: Open) {
    tables.delete(t.code);
    setTimeout(() => { void t.table.close(); for (const c of t.clients) c.ws.close(1012, 'Reopen'); }, 50);
  }
  function load(code: string): Promise<Open | null> {
    let p = tables.get(code);
    if (!p) {
      if (tables.size >= limits.tables) throw new TableError('server-full');
      p = store.table(code).then(r => (r ? attach(code, r.game, r.done) : null));
      tables.set(code, p);
      p.then(t => { if (!t) tables.delete(code); }, () => tables.delete(code));
    }
    return p;
  }
  async function create(key: string): Promise<Open> {
    if (tables.size >= limits.tables) throw new TableError('server-full');
    const letters = 'BCDFGHJKLMNPQRSTVWXZ'; // no vowels, so no accidental words
    let code: string;
    do { code = Array.from({ length: 4 }, () => letters[randomInt(letters.length)]).join(''); } while (tables.has(code) || await store.codeTaken(code));
    const game = Table.blank(randomUUID(), code, designs[0], scramble(key));
    await store.save({ game });
    const t = attach(code, game); tables.set(code, Promise.resolve(t));
    return t;
  }

  async function handle(c: Client, msg: ToServer) {
    const t = c.open;
    if (msg?.m === 'ping') { send(c, { m: 'pong' }); return; }
    if (msg?.m === 'host' && !t) {
      let key = String(msg.key ?? ''), at = msg.code && key ? await load(String(msg.code).toUpperCase()) : null;
      if (!at || at.table.game.screen !== scramble(key)) {
        if (!opened.take(c.address)) throw new TableError('slow-down');
        at = await create(key = secret());
      }
      if (c.ws.readyState !== 1) return;
      c.open = at; c.screen = true; at.clients.add(c);
      send(c, { m: 'hosted', code: at.code, key, url: `${o.base}/join/${at.code}`, version: o.version });
      at.table.screen(c.n, true);
    } else if (msg?.m === 'join' && !t) {
      if (wrong.spent(c.address)) throw new TableError('slow-down');
      const at = await byCode(String(msg.code).toUpperCase());
      if (!at) { wrong.take(c.address); send(c, { m: 'gone', code: 'no-table' }); return; }
      const known = typeof msg.token === 'string' && at.table.seatOf(scramble(msg.token)) >= 0;
      if (!known && msg.rejoin) { send(c, { m: 'gone', code: 'seat-cleared' }); return; }
      if (c.ws.readyState !== 1) return;
      const token = known ? msg.token! : secret(), name = String(msg.name ?? '').slice(0, 40);
      if (!known) {
        // Before a game, the code is all it takes: the host can still remove somebody. Once a game is running every seat belongs to a person,
        // so whoever hosts the table says who may take the place of someone who is away.
        if (at.table.game.status === 'lobby') { if (at.table.game.seats.length >= 8) throw new TableError('full'); await sit(c, at, token, name, !!msg.board); return; }
        if (!at.table.empty.length) throw new TableError('started');
        if (at.knocks.size >= 8) throw new TableError('full');
        const seat = at.table.lost(name);
        at.knocks.set(c.n, { c, key: scramble(token), token, name, seat, board: !!msg.board }); send(c, { m: 'knocking' }); for (const x of at.clients) view(at, x); return;
      }
      await sit(c, at, token, name, !!msg.board);
    } else if (msg?.m === 'watch' && !t) {
      if (wrong.spent(c.address)) throw new TableError('slow-down');
      const at = await byCode(String(msg.code).toUpperCase());
      if (!at) { wrong.take(c.address); send(c, { m: 'gone', code: 'no-table' }); return; }
      if (c.ws.readyState !== 1) return;
      c.open = at; at.clients.add(c); send(c, { m: 'joined', token: '', code: at.code, version: o.version }); view(at, c);
    } else if (msg?.m === 'share' && t) {
      const key = scramble(String(msg.secret)); if (key !== (c.screen ? t.table.game.screen : c.key)) throw new TableError('bad-message');
      for (const [k, p] of passes) if (p.from === c.n || p.until < Date.now()) passes.delete(k);
      if (passes.size > 2000) throw new TableError('server-full');
      let pass: string; do { pass = String(randomInt(1e6)).padStart(6, '0'); } while (passes.has(pass));
      passes.set(pass, { code: t.code, screen: c.screen, secret: String(msg.secret), name: String(msg.name ?? '').slice(0, 40), from: c.n, until: Date.now() + PASS }); send(c, { m: 'shared', pass });
    } else if (msg?.m === 'use' && !t) {
      if (wrong.spent(c.address)) throw new TableError('slow-down');
      const p = passes.get(String(msg.pass)); passes.delete(String(msg.pass));
      if (!p || p.until < Date.now()) { wrong.take(c.address); throw new TableError('bad-pass'); }
      send(c, { m: 'pass', code: p.code, screen: p.screen, secret: p.secret, name: p.name });
    } else if (msg?.m === 'admit' && t) {
      if (!c.screen && !t.table.leads(t.table.seatOf(c.key))) throw new TableError('screen-only');
      const k = t.knocks.get(Number(msg.id)); if (!k) return; const seat = k.seat >= 0 ? k.seat : Number(msg.seat ?? -1), lobby = t.table.game.status === 'lobby';
      if (msg.ok && !lobby && !t.table.empty.includes(seat)) throw new TableError('no-seat');
      t.knocks.delete(k.c.n);
      if (!msg.ok) { send(k.c, { m: 'gone', code: 'not-let-in' }); for (const x of t.clients) view(t, x); return; }
      if (!lobby) await t.table.give(seat, k.key, k.name); if (k.c.ws.readyState === 1) await sit(k.c, t, k.token, k.name, k.board); else for (const x of t.clients) view(t, x);
    } else if (msg?.m === 'mine' && !t) {
      send(c, { m: 'mine', games: await mine(Array.isArray(msg.list) ? msg.list.slice(0, 12) : []) });
    } else if (msg?.m === 'cmd' && t && msg.c && typeof msg.c === 'object') {
      const id = String(msg.id).slice(0, 64);
      try { await t.table.command(msg.c, c.screen ? null : c.key, id); send(c, { m: 'ok', id }); }
      catch (e) { const code = errorCode(e); if (!code) throw e; send(c, { m: 'error', code, id }); }
    } else if (msg?.m === 'shown' && t) t.table.showed(c.n, Number(msg.seq), !!msg.idle);
    else if (msg?.m === 'hold' && t) {
      const p = t.table.shaker(c.screen ? null : c.key), whole = (v: unknown, low: number) => Math.max(low, Math.min(100, Math.round(Number(v)) || 0)), n = whole(msg.n, -1), x = whole(msg.x, -100), y = whole(msg.y, -100); if (p >= 0) for (const to of t.clients) if (to !== c) send(to, { m: 'hold', p, n, x, y });
    } else if (msg?.m === 'recent' && t) send(c, { m: 'recent', games: await store.recent(t.code) });
    else throw new TableError('bad-message');
  }

  const http = createServer((req, res) => {
    let path: string;
    try { path = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname); } catch { res.writeHead(400).end(); return; }
    if (o.proxied && req.headers['x-forwarded-proto'] === 'http') { res.writeHead(301, { location: o.base + path }).end(); return; }
    if (path === '/health') {
      void store.healthy().then(ok => res.writeHead(ok ? 200 : 503, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify({ ok, version: o.version })));
      return;
    }
    const f = files.get(path === '/' || path.startsWith('/play/') ? '/screen.html' : path === '/join' || path.startsWith('/join/') ? '/phone.html' : path);
    if (!f || (req.method !== 'GET' && req.method !== 'HEAD')) { res.writeHead(404, { 'content-type': 'text/plain' }).end('Not found'); return; }
    const head = { ...HEADERS, 'content-type': f.type, etag: f.tag, 'cache-control': f.hashed ? 'public, max-age=31536000, immutable' : 'no-cache' };
    if (req.headers['if-none-match'] === f.tag) { res.writeHead(304, head).end(); return; }
    res.writeHead(200, head).end(req.method === 'HEAD' ? undefined : f.body);
  });

  const wss = new WebSocketServer({ server: http, path: '/ws', maxPayload: 16 * 1024 });
  const addressOf = (req: IncomingMessage) => (o.proxied && String(req.headers['cf-connecting-ip'] ?? '')) || req.socket.remoteAddress || '?';
  let count = 0;
  wss.on('connection', (ws, req) => {
    const c: Client = { ws, n: ++count, address: addressOf(req), open: null, key: '', screen: false, alive: true, line: Promise.resolve() };
    const n = (lines.get(c.address) ?? 0) + 1; lines.set(c.address, n);
    let budget = limits.messages;
    const refill = setInterval(() => { budget = limits.messages; }, 2000);
    ws.on('pong', () => { c.alive = true; });
    ws.on('error', () => ws.terminate());
    ws.on('close', () => {
      clearInterval(refill);
      const left = lines.get(c.address)! - 1; if (left) lines.set(c.address, left); else lines.delete(c.address);
      const t = c.open; if (!t) { unknock(c); return; }
      t.clients.delete(c); t.used = Date.now();
      t.table.screen(c.n, false);
      if (c.key && ![...t.clients].some(x => x.key === c.key)) t.table.phone(c.key, false);
    });
    if (n > limits.perAddress) { ws.close(1008, 'Too many connections'); return; }
    ws.on('message', raw => {
      if (--budget < 0) { ws.close(1008, 'Too many messages'); return; }
      // One message at a time from each client, in the order they were sent.
      c.line = c.line.then(async () => {
        try { await handle(c, JSON.parse(String(raw))); } catch (e) {
          const code = e instanceof SyntaxError ? 'bad-message' : errorCode(e);
          if (!code) console.error('Message failed', e);
          send(c, { m: 'error', code: code ?? 'storage' });
        }
      });
    });
  });

  const sweep = () => store.sweep().then(n => { if (n) console.log(`Cleared ${n} old games`); }, e => console.error('Clean-up failed', e.message));
  const beat = setInterval(() => {
    for (const p of tables.values()) void p.then(t => {
      if (!t) return;
      for (const c of t.clients) { if (!c.alive) c.ws.terminate(); c.alive = false; }
      if (!t.clients.size && Date.now() - t.used > UNLOAD) { tables.delete(t.code); void t.table.close(); }
    });
    for (const ws of wss.clients) ws.ping();
  }, BEAT);
  const hourly = setInterval(sweep, 60 * MINUTE);
  return {
    http,
    async listen(port: number, host?: string) {
      await store.init(); await sweep();
      await new Promise<void>((ok, bad) => { http.once('error', bad); http.listen(port, host, () => { http.off('error', bad); ok(); }); });
      return (http.address() as { port: number }).port;
    },
    /** Finishes what is being saved, then hangs up. Everyone reconnects to whatever starts next. */
    async close() {
      clearInterval(beat); clearInterval(hourly);
      const list = (await Promise.all([...tables.values()].map(p => p.catch(() => null)))).filter(t => t !== null);
      await Promise.all(list.map(t => t.table.close()));
      for (const ws of wss.clients) ws.close(1012, 'Restarting');
      const stuck = setTimeout(() => { for (const ws of wss.clients) ws.terminate(); http.closeAllConnections(); }, 1500);
      wss.close(); await new Promise<void>(ok => { http.close(() => ok()); http.closeIdleConnections(); });
      clearTimeout(stuck);
      await store.close();
    },
  };
}
