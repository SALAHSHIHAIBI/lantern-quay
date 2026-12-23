// Where the big screen gets its game from: a server (phones can join) or a table inside this page.
import { Room, type Command, type View } from '../room/room.ts';
export interface Link { send(c: Command): void }
export interface Handlers { view(v: View): void; invite(url: string): void; note(text: string, keep?: boolean): void }
declare const LOCAL: boolean;
const mem = {
  get(k: string) { try { return JSON.parse(localStorage.getItem(k) ?? 'null'); } catch { return null; } },
  set(k: string, v: unknown) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage is off */ } },
};
export function connect(h: Handlers): Link { return LOCAL ? localLink(h) : serverLink(h); }

function localLink(h: Handlers): Link {
  const seed = () => crypto.getRandomValues(new Uint32Array(1))[0];
  const changed = (events: View['events']) => { h.view(room.view(events, -1)); mem.set('lq-table', room.save()); };
  let room: Room;
  try { const old = mem.get('lq-table'); room = old ? Room.restore(old, changed, seed) : new Room('HOME', changed, seed); } catch { room = new Room('HOME', changed, seed); }
  if (!room.seats.length) { room.command({ c: 'addCouch', name: 'You', pad: -1 }, 'screen'); for (const skill of ['easy', 'steady', 'sharp'] as const) room.command({ c: 'addBot', skill }, 'screen'); }
  else queueMicrotask(() => h.view(room.view([], -1)));
  return { send: c => { try { room.command(c, 'screen'); } catch (e) { h.note((e as Error).message); } } };
}
function serverLink(h: Handlers): Link {
  let ws: WebSocket, retry = 500;
  const open = () => {
    ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
    ws.onopen = () => { const old = mem.get('lq-host') ?? {}; ws.send(JSON.stringify({ m: 'host', code: old.code, key: old.key })); };
    ws.onmessage = e => {
      const msg = JSON.parse(e.data);
      if (msg.m === 'hosted') { retry = 500; mem.set('lq-host', { code: msg.code, key: msg.key }); h.invite(msg.url); h.note(''); }
      else if (msg.m === 'view') h.view(msg.v);
      else if (msg.m === 'error') h.note(msg.text);
    };
    ws.onclose = () => { h.note('Lost the server, reconnecting…', true); setTimeout(open, retry); retry = Math.min(8000, retry * 2); };
  };
  open();
  return { send: c => { if (ws.readyState === 1) ws.send(JSON.stringify({ m: 'cmd', c })); else h.note('Reconnecting…'); } };
}
