// The line to the server. It reconnects by itself, and sends a command again until the server confirms it.
import type { ToClient, ToServer } from '../table/protocol.ts';
import type { Command } from '../table/table.ts';

export const store = {
  get(k: string) { try { return localStorage.getItem('di-' + k) ?? ''; } catch { return ''; } },
  set(k: string, v: string) { try { if (v) localStorage.setItem('di-' + k, v); else localStorage.removeItem('di-' + k); } catch { /* private mode */ } },
};
/** The table this phone last sat at, so that opening the plain address is enough to come back. */
export function lastTable(): string { try { return store.get('code') || (Object.keys(localStorage).find(k => /^di-seat-[A-Z]{4}$/.test(k))?.slice(8) ?? ''); } catch { return ''; } }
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
/** Loads the words, and the styles, of a design. */
export async function loadWords(id: string) {
  const href = `/designs/${id}/style.css`; let link = document.getElementById('design') as HTMLLinkElement | null;
  if (!link) { link = document.createElement('link'); link.id = 'design'; link.rel = 'stylesheet'; document.head.append(link); }
  if (link.getAttribute('href') !== href) await new Promise<void>(ok => { link.onload = link.onerror = () => ok(); link.href = href; });
  const url = `/designs/${id}/words.js`;
  return (await import(url)).default as import('./contract.ts').Words;
}
