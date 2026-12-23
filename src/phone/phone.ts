import { actor } from '../engine/engine.ts';
import { totalMs } from '../room/pace.ts';
import { PRESETS, type Command, type PresetId, type View } from '../room/room.ts';
import { badge, esc } from '../ui/look.ts';
import { Panel } from '../ui/panel.ts';
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const mem = { get: (k: string) => { try { return localStorage.getItem(k) ?? ''; } catch { return ''; } }, set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } } };
let ws: WebSocket | null = null, code = decodeURIComponent(location.pathname.split('/')[2] ?? '').toUpperCase(), name = '', token = '';
let retry = 500, noteTimer = 0, wasMine = false, showTimer = 0;
$<HTMLInputElement>('code').value = code; $<HTMLInputElement>('name').value = mem.get('lq-name');
const show = (id: string) => ['join', 'lobby', 'panel'].forEach(x => { $(x).hidden = x !== id; });
function note(text: string, keep = false) {
  $('note').textContent = text; $('note').hidden = false; clearTimeout(noteTimer);
  if (!keep) noteTimer = window.setTimeout(() => { $('note').hidden = true; }, 3000);
}
const send = (c: Command) => ws?.readyState === 1 ? ws.send(JSON.stringify({ m: 'cmd', c })) : note('Reconnecting…');
const panel = new Panel($('panel'), a => send({ c: 'act', seat: -1, a }));

function connect(rejoin: boolean) {
  if (ws && ws.readyState < 2) return;
  const sock = ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
  sock.onopen = () => sock.send(JSON.stringify({ m: 'join', code, name, token, rejoin }));
  sock.onmessage = e => {
    const msg = JSON.parse(e.data);
    if (msg.m === 'joined') { token = msg.token; retry = 500; mem.set(`lq-${code}`, token); mem.set('lq-name', name); history.replaceState(null, '', `/join/${code}`); $('note').hidden = true; }
    else if (msg.m === 'error') { note(msg.text); panel.free(); if (!token) { sock.onclose = null; sock.close(); } }
    else if (msg.m === 'gone') { token = ''; mem.set(`lq-${code}`, ''); sock.onclose = null; sock.close(); show('join'); note(msg.text); }
    else if (msg.m === 'view') {
      // Let the big screen show the dice or card before the phone gives the result away.
      const v = msg.v as View; clearTimeout(showTimer);
      const wait = v.events.some(x => x.e === 'dice') ? Math.min(3500, totalMs(v.events)) : 0;
      showTimer = window.setTimeout(() => draw(v), wait);
    }
  };
  sock.onclose = () => { if (!token) { note('Could not reach the table'); return; } note('Reconnecting…', true); setTimeout(() => connect(true), retry); retry = Math.min(8000, retry * 2); };
}
function draw(v: View) {
  if (v.you < 0) { token = ''; mem.set(`lq-${code}`, ''); if (ws) { ws.onclose = null; ws.close(); } show('join'); note('You left the table'); return; }
  if (v.game) {
    show('panel'); panel.update(v, v.you);
    if (v.seats[v.you].auto) { $('panel').querySelector('.body')!.insertAdjacentHTML('afterbegin', '<div class="acts"><button id="resume" class="main big">The computer is playing for you. Take over</button></div>'); $('resume').onclick = () => send({ c: 'auto', seat: v.you, on: false }); }
    const mine = actor(v.game) === v.you;
    if (mine && !wasMine) navigator.vibrate?.(120);
    wasMine = mine;
    if (v.game.phase.k === 'over') { $('panel').querySelector('.body')!.insertAdjacentHTML('beforeend', '<div class="acts"><button id="again" class="main big">Back to the lobby</button></div>'); $('again').onclick = () => send({ c: 'lobby' }); }
    return;
  }
  show('lobby');
  $('lobby').innerHTML = `<h1>Table ${esc(v.code)}</h1><ul>${v.seats.map((s, i) => `<li>${badge(i)}<b>${esc(s.name)}</b>${i === v.you ? 'You' : s.kind === 'bot' ? `<button data-c='{"c":"remove","seat":${i}}'>Remove</button>` : ''}</li>`).join('')}</ul>
    ${v.seats.length < 6 ? `<h3>Add a computer captain</h3><div class="grid" style="grid-template-columns:repeat(3,1fr)">${['easy', 'steady', 'sharp'].map(k => `<button data-c='{"c":"addBot","skill":"${k}"}'>${k[0].toUpperCase() + k.slice(1)}</button>`).join('')}</div>` : ''}
    <h3>Game length</h3><div class="grid">${(Object.keys(PRESETS) as PresetId[]).map(k => `<button class="${k === v.preset ? 'on' : ''}" data-c='{"c":"preset","id":"${k}"}'>${PRESETS[k].label}</button>`).join('')}</div>
    <button class="main wide" ${v.seats.length < 2 ? 'disabled' : ''} data-c='{"c":"start"}'>${v.seats.length < 2 ? 'Waiting for one more captain' : 'Start the game'}</button>
    <button class="wide" style="margin-top:10px" data-c='{"c":"remove","seat":${v.you}}'>Leave the table</button>`;
}
$('lobby').addEventListener('click', e => { const b = (e.target as Element).closest<HTMLElement>('[data-c]'); if (b) send(JSON.parse(b.dataset.c!)); });
$('join').querySelector('form')!.addEventListener('submit', e => {
  e.preventDefault(); code = $<HTMLInputElement>('code').value.trim().toUpperCase(); name = $<HTMLInputElement>('name').value.trim(); token = ''; connect(false);
});
document.addEventListener('visibilitychange', () => { if (!document.hidden && token) connect(true); });
if (code && mem.get(`lq-${code}`)) { token = mem.get(`lq-${code}`); name = mem.get('lq-name'); connect(true); }
show('join');
