// The line to the server. It reconnects by itself, and sends a command again until the server confirms it.
import type { ErrorCode, MyGame, ToClient, ToServer } from '../table/protocol.ts';
import type { Command } from '../table/table.ts';

export const store = {
  get(k: string) { try { return localStorage.getItem('di-' + k) ?? ''; } catch { return ''; } },
  set(k: string, v: string) { try { if (v) localStorage.setItem('di-' + k, v); else localStorage.removeItem('di-' + k); } catch { /* private mode */ } },
};
/** The table this phone last sat at, so that opening the plain address is enough to come back. '-' means the player left it on purpose. */
export function lastTable(): string { const c = store.get('code'); if (c) return c === '-' ? '' : c; return myKeys().find(k => !k.host)?.code ?? ''; }
/** Every table this browser has a key for: the ones it opened and the seats it took. */
export function myKeys(): { code: string; secret: string; host: boolean }[] {
  try { return Object.keys(localStorage).flatMap(k => { const m = /^di-(seat|host)-([A-Z]{4})$/.exec(k); return m && localStorage.getItem(k) ? [{ code: m[2], secret: localStorage.getItem(k)!, host: m[1] === 'host' }] : []; }); } catch { return []; }
}
/** One question to the server, on a line of its own. */
function once<K extends ToClient['m']>(ask: ToServer, k: K): Promise<Extract<ToClient, { m: K }> | { m: 'error'; code: ErrorCode }> {
  return new Promise(done => {
    const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`), end = (x: Parameters<typeof done>[0]) => { clearTimeout(late); done(x); ws.close(); }, late = setTimeout(() => end({ m: 'error', code: 'bad-message' }), 10000);
    ws.onopen = () => ws.send(JSON.stringify(ask)); ws.onerror = () => end({ m: 'error', code: 'bad-message' });
    ws.onmessage = e => { const m = JSON.parse(e.data) as ToClient; if (m.m === 'error' || m.m === k) end(m as Extract<ToClient, { m: K }>); };
  });
}
/** Keeps a key in this browser, and gives back the page that uses it. */
export function keep(code: string, host: boolean, secret: string, onPhone: boolean, name = ''): string {
  if (name) store.set('name', name);
  if (host) { store.set(`host-${code}`, secret); store.set('table', JSON.stringify({ code, key: secret })); return onPhone ? '/?screen' : '/'; }
  store.set(`seat-${code}`, secret); store.set('code', code); return `${onPhone ? '/join' : '/play'}/${code}`;
}
/** Asks what a short code from another device stands for. Gives back the page to open, or the reason it did not work. */
export async function redeem(pass: string, onPhone: boolean): Promise<{ to: string } | { error: ErrorCode }> {
  const m = await once({ m: 'use', pass }, 'pass'); return m.m === 'error' ? { error: m.code } : { to: keep(m.code, m.screen, m.secret, onPhone, m.name) };
}
/** The tables this browser can go back to. Keys that no longer open anything are dropped. */
export async function myGames(): Promise<MyGame[]> {
  const keys = myKeys().slice(0, 12); if (!keys.length) return []; const m = await once({ m: 'mine', list: keys.map(({ code, secret }) => ({ code, secret })) }, 'mine'); if (m.m === 'error') return [];
  for (const k of keys) if (!m.games.some(g => g.code === k.code && (k.host ? g.host : g.seat >= 0))) store.set(`${k.host ? 'host' : 'seat'}-${k.code}`, '');
  return m.games.filter(g => g.host || !m.games.some(x => x.host && x.code === g.code));
}
export class Link {
  private ws: WebSocket | null = null; private pending = new Map<string, Command>(); private retry = 400; private timer = 0; private ready = false; private stopped = true; private n = 0; private doubt = 0;
  private hello: () => ToServer; private hear: (m: ToClient) => void; private state: (up: boolean) => void;
  constructor(hello: () => ToServer, hear: (m: ToClient) => void, state: (up: boolean) => void) {
    this.hello = hello; this.hear = hear; this.state = state;
    // Back from another app, from sleep or from another network: the old line may be dead without anyone having said so.
    const back = () => { if (document.hidden || this.stopped) return; if (this.ws) this.check(2500); else { this.retry = 400; this.open(); } };
    document.addEventListener('visibilitychange', back); addEventListener('online', back); addEventListener('focus', back);
    addEventListener('pageshow', e => { if (e.persisted && !this.stopped) this.renew(); });
    setInterval(() => { if (!document.hidden && this.ws) this.check(6000); }, 15000);
  }
  /** Replaces the line if nothing is heard within `ms`. */
  private check(ms: number) { if (this.doubt) return; this.doubt = window.setTimeout(() => this.renew(), ms); if (this.ws?.readyState === 1) this.ws.send('{"m":"ping"}'); }
  private sure() { clearTimeout(this.doubt); this.doubt = 0; }
  private renew() { this.sure(); const old = this.ws; this.ws = null; this.ready = false; this.resend = true; this.state(false); this.open(); old?.close(); }
  open() {
    clearTimeout(this.timer); this.stopped = false; if (this.ws) return;
    const ws = this.ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
    this.sure(); this.check(10000);
    ws.onopen = () => ws.send(JSON.stringify(this.hello()));
    ws.onmessage = ev => {
      if (this.ws !== ws) return; this.sure();
      const m = JSON.parse(ev.data) as ToClient;
      if (m.m === 'hosted' || m.m === 'joined') { this.ready = true; this.retry = 400; this.state(true); }
      if (m.m === 'view' && this.pending.size && this.resend) { this.resend = false; for (const [id, c] of this.pending) this.write({ m: 'cmd', id, c }); }
      if (m.m === 'ok' || m.m === 'error') this.pending.delete(m.id ?? '');
      if (m.m !== 'pong') this.hear(m);
    };
    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.sure(); this.ws = null; this.ready = false; this.resend = true; if (this.stopped) return;
      this.state(false); this.timer = window.setTimeout(() => this.open(), this.retry * (0.7 + Math.random() * 0.6)); this.retry = Math.min(8000, this.retry * 1.8);
    };
  }
  private resend = false;
  private write(m: ToServer) { if (this.ready && this.ws?.readyState === 1) this.ws.send(JSON.stringify(m)); }
  send(m: ToServer) { this.write(m); }
  cmd(c: Command) { const id = `${Date.now().toString(36)}-${this.n++}-${Math.random().toString(36).slice(2, 8)}`; this.pending.set(id, c); this.write({ m: 'cmd', id, c }); }
  stop() { this.stopped = true; this.sure(); clearTimeout(this.timer); this.pending.clear(); const w = this.ws; this.ws = null; this.ready = false; w?.close(); }
}
declare const VERSION: string;
/** A design's file of exactly this version, never one a browser kept from before. */
export const designFile = (id: string, file: string) => `/designs/${id}/${file}?v=${VERSION}`;
/** Loads the words, and the styles, of a design. */
export async function loadWords(id: string) {
  const href = designFile(id, 'style.css'); let link = document.getElementById('design') as HTMLLinkElement | null;
  if (!link) { link = document.createElement('link'); link.id = 'design'; link.rel = 'stylesheet'; document.head.append(link); }
  if (link.getAttribute('href') !== href) await new Promise<void>(ok => { link.onload = link.onerror = () => ok(); link.href = href; });
  const url = designFile(id, 'words.js');
  return (await import(url)).default as import('./contract.ts').Words;
}
export async function loadSounds(id: string) {
  const url = designFile(id, 'sounds.js');
  try { return (await import(url)).default as import('./contract.ts').Sounds; } catch { return {}; }
}
