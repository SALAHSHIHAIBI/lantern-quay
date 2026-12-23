// Serves the pages and carries messages between one big screen and its phones.
import { createServer } from 'node:http';
import { randomBytes, randomInt } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFile } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { dirname, extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, type WebSocket } from 'ws';
import type { Event } from '../engine/types.ts';
import { Room, type Saved } from '../room/room.ts';

const PORT = Number(process.env.PORT ?? 8080);
const here = dirname(fileURLToPath(import.meta.url));
const PUBLIC = join(here, 'public'), SAVES = process.env.SAVES ?? join(here, '..', 'saves');
const MAX_ROOMS = 200, IDLE_MS = 6 * 3600e3;
const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml' };

/** The address phones should use. A real network card beats virtual ones made by VPNs, WSL or Docker. */
function lanAddress(): string {
  const found = Object.entries(networkInterfaces()).flatMap(([name, list]) =>
    (list ?? []).filter(a => a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.')).map(a => ({ name, ip: a.address })));
  const score = (x: { name: string; ip: string }) =>
    (/(vethernet|wsl|docker|br-|veth|virtual|vmware|vbox|tailscale|tun|tap|zt)/i.test(x.name) ? 0 : 10) + (x.ip.startsWith('192.168.') ? 3 : x.ip.startsWith('10.') ? 2 : 1);
  return found.sort((a, b) => score(b) - score(a))[0]?.ip ?? 'localhost';
}
const BASE = (process.env.PUBLIC_URL ?? `http://${lanAddress()}:${PORT}`).replace(/\/$/, '');

interface Client { ws: WebSocket; table: Table | null; token: string; screen: boolean; alive: boolean }
interface Table { room: Room; key: string; clients: Set<Client>; used: number }
const tables = new Map<string, Table>();
const seed = () => randomInt(2 ** 32);

function send(c: Client, msg: unknown) { if (c.ws.readyState === 1) c.ws.send(JSON.stringify(msg)); }
function openTable(code: string, key: string, saved?: Saved): Table {
  const changed = (events: Event[]) => {
    t.used = Date.now();
    for (const c of t.clients) send(c, { m: 'view', v: t.room.view(events, c.screen ? -1 : t.room.seatOf(c.token)) });
    store(t);
  };
  const t = { key, clients: new Set<Client>(), used: Date.now() } as Table;
  t.room = saved ? Room.restore(saved, changed, seed) : new Room(code, changed, seed);
  tables.set(code, t);
  return t;
}
const pending = new Map<string, NodeJS.Timeout>();
function store(t: Table) {
  const code = t.room.code;
  if (pending.has(code)) return;
  pending.set(code, setTimeout(() => {
    pending.delete(code);
    if (tables.has(code)) writeFile(join(SAVES, `${code}.json`), JSON.stringify({ key: t.key, room: t.room.save() }), { mode: 0o600 }, e => { if (e) console.error('Could not save', code, e.message); });
  }, 500));
}
function newCode(): string {
  const letters = 'BCDFGHJKLMNPQRSTVWXZ'; // no vowels, so no accidental words
  let code = '';
  do { code = Array.from({ length: 4 }, () => letters[randomInt(letters.length)]).join(''); } while (tables.has(code));
  return code;
}

mkdirSync(SAVES, { recursive: true });
for (const f of readdirSync(SAVES).filter(f => /^[A-Z]{4}\.json$/.test(f))) {
  const path = join(SAVES, f);
  if (Date.now() - statSync(path).mtimeMs > IDLE_MS) { rmSync(path); continue; }
  try { const d = JSON.parse(readFileSync(path, 'utf8')); openTable(d.room.code, d.key, d.room); } catch { console.error('Skipped a damaged save:', f); }
}

const http = createServer((req, res) => {
  let path: string;
  try { path = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname); } catch { res.writeHead(400).end(); return; }
  const file = path === '/' ? 'tv.html' : path === '/join' || path.startsWith('/join/') ? 'phone.html' : path.slice(1);
  const full = normalize(join(PUBLIC, file));
  if (!full.startsWith(PUBLIC + sep) || !existsSync(full) || !statSync(full).isFile()) { res.writeHead(404, { 'content-type': 'text/plain' }).end('Not found'); return; }
  res.writeHead(200, { 'content-type': TYPES[extname(full)] ?? 'application/octet-stream', 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff' });
  res.end(readFileSync(full));
});

const wss = new WebSocketServer({ server: http, path: '/ws', maxPayload: 16 * 1024 });
wss.on('connection', ws => {
  const c: Client = { ws, table: null, token: '', screen: false, alive: true };
  let budget = 40;
  const refill = setInterval(() => { budget = 40; }, 2000);
  ws.on('pong', () => { c.alive = true; });
  ws.on('error', () => ws.terminate());
  ws.on('close', () => {
    clearInterval(refill);
    const t = c.table; if (!t) return;
    t.clients.delete(c);
    if (!c.screen && ![...t.clients].some(o => o.token === c.token)) t.room.leave(c.token);
  });
  ws.on('message', raw => {
    if (--budget < 0) { ws.close(1008, 'Too many messages'); return; }
    try { handle(c, JSON.parse(String(raw))); } catch (e) { send(c, { m: 'error', text: e instanceof SyntaxError ? 'Bad message' : (e as Error).message }); }
  });
});
function handle(c: Client, msg: any) {
  if (msg?.m === 'host' && !c.table) {
    let t = tables.get(String(msg.code));
    if (!t || t.key !== msg.key) {
      if (tables.size >= MAX_ROOMS) throw new Error('The server is full, try again later');
      t = openTable(newCode(), randomBytes(16).toString('hex'));
    }
    c.table = t; c.screen = true; t.clients.add(c);
    const code = t.room.code;
    send(c, { m: 'hosted', code, key: t.key, url: `${BASE}/join/${code}` });
    send(c, { m: 'view', v: t.room.view([], -1) });
  } else if (msg?.m === 'join' && !c.table) {
    const t = tables.get(String(msg.code).toUpperCase());
    if (!t) { send(c, { m: 'gone', text: 'No table has that code' }); return; }
    const known = typeof msg.token === 'string' && t.room.seatOf(msg.token) >= 0;
    c.token = known ? msg.token : randomBytes(16).toString('hex');
    if (!known && msg.rejoin) { send(c, { m: 'gone', text: 'Your seat was cleared. Join again' }); return; }
    c.table = t; t.clients.add(c);
    try { t.room.join(msg.name, c.token); } catch (e) { t.clients.delete(c); c.table = null; throw e; }
    send(c, { m: 'joined', token: c.token, code: t.room.code });
  } else if (msg?.m === 'cmd' && c.table && msg.c && typeof msg.c === 'object') {
    c.table.room.command(msg.c, c.screen ? 'screen' : c.table.room.seatOf(c.token));
  } else throw new Error('Not connected to a table');
}
setInterval(() => {
  for (const ws of wss.clients) ws.ping();
  for (const t of tables.values()) for (const c of t.clients) { if (!c.alive) c.ws.terminate(); c.alive = false; }
  for (const [code, t] of tables) if (!t.clients.size && Date.now() - t.used > IDLE_MS) { t.room.close(); tables.delete(code); rmSync(join(SAVES, `${code}.json`), { force: true }); }
}, 15000).unref();
http.on('error', (e: NodeJS.ErrnoException) => {
  console.error(e.code === 'EADDRINUSE' ? `Port ${PORT} is taken. Try: PORT=8090 npm start` : e.message); process.exit(1);
});
http.listen(PORT, () => console.log(`Lantern Quay is open.\n  Big screen: ${BASE}  (or http://localhost:${PORT} on this computer)\n  Phones:     scan the code on the big screen, on the same Wi-Fi\n`));
