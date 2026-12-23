import { actor } from '../engine/engine.ts';
import type { ToClient } from '../table/protocol.ts';
import type { Command, View } from '../table/table.ts';
import type { Words } from './contract.ts';
import { Link, lastTable, loadWords, store } from './link.ts';
import { Panel } from './panel.ts';
import { esc } from './say.ts';
import { gone, seatList, upToDate } from './shared.ts';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
let code = decodeURIComponent(location.pathname.split('/')[2] ?? '').toUpperCase().slice(0, 4) || lastTable(), name = store.get('name'), token = '', wasMine = false, held: View | null = null, shown: View | null = null, noteTimer = 0;
let words: Words, panel: Panel;
const show = (id: string) => ['join', 'lobby', 'panel'].forEach(x => { $(x).hidden = x !== id; });
function note(text: string, keep = false) { $('note').textContent = text; $('note').hidden = !text; clearTimeout(noteTimer); if (!keep) noteTimer = window.setTimeout(() => { $('note').hidden = true; }, 3500); }
const cmd = (c: Command) => link.cmd(c);

const link = new Link(() => ({ m: 'join', code, name, token, rejoin: !!token }), (m: ToClient) => {
  if (m.m === 'joined') { upToDate(m.version); token = m.token; store.set(`seat-${code}`, token); store.set('name', name); store.set('code', code); history.replaceState(null, '', `/join/${code}`); }
  else if (m.m === 'error') { note(words.errors[m.code]); panel.free(); if (!token) link.stop(); }
  else if (m.m === 'gone') leave(words.errors[m.code]);
  else if (m.m === 'view') {
    // Let the big screen show the dice or the card before the phone gives it away.
    held = m.v; if (!m.busy || !shown) void draw(); else $('panel').classList.add('busy');
  } else if (m.m === 'shown' && held && m.seq >= held.seq) void draw();
}, up => note(up ? '' : 'Reconnecting…', !up));
function leave(why: string) { token = ''; store.set(`seat-${code}`, ''); store.set('code', ''); link.stop(); held = shown = null; show('join'); note(why); }

async function design(id: string) { if (words?.id === id) return; words = await loadWords(id); panel.w = words; title(); }
function title() { document.title = words.title; document.querySelectorAll('[data-title]').forEach(e => { e.textContent = words.title; }); }
async function draw() {
  const v = shown = held!; await design(v.design); if (v !== shown) return;
  if (v.you < 0) { leave('You left the table'); return; }
  if (v.game) {
    show('panel'); const over = v.game.phase.k === 'over', mine = actor(v.game) === v.you;
    panel.update(v, v.you, v.seats[v.you].auto ? '<div class="acts"><button data-x="resume" class="main">The computer is playing for you. Take over</button></div>' : over ? '<div class="acts"><button data-x="again" class="main">Play again</button><button data-x="lobby">Change players</button></div>' : '');
    if (mine && !wasMine && navigator.userActivation?.hasBeenActive) navigator.vibrate?.(120); wasMine = mine; return;
  }
  show('lobby'); const full = v.seats.length >= 8;
  $('lobby').innerHTML = `<h1>${esc(words.title)}</h1><p>Table <b>${esc(v.code)}</b></p>${seatList(words, v, v.you)}
    <label class="field">Your name<input id="rename" maxlength="14" value="${esc(v.seats[v.you].name)}"></label>
    <h3>Add a computer player</h3><div class="three">${(['easy', 'steady', 'sharp'] as const).map(k => `<button ${full ? 'disabled' : ''} data-c='{"c":"addBot","skill":"${k}"}'>${k[0].toUpperCase() + k.slice(1)}</button>`).join('')}</div>
    <div class="acts"><button class="main big" ${v.seats.length < 2 ? 'disabled' : ''} data-c='{"c":"start"}'>${v.seats.length < 2 ? 'Waiting for another player' : 'Start the game'}</button><button data-c='{"c":"remove","seat":${v.you}}'>Leave the table</button></div>`;
  $<HTMLInputElement>('rename').onchange = e => cmd({ c: 'rename', seat: v.you, name: (e.target as HTMLInputElement).value });
}
document.addEventListener('click', e => {
  const b = (e.target as Element).closest<HTMLElement>('[data-c],[data-x]'); if (!b) return;
  if (b.dataset.c) cmd(JSON.parse(b.dataset.c));
  else if (b.dataset.x === 'resume') cmd({ c: 'auto', seat: shown!.you, on: false }); else cmd({ c: b.dataset.x === 'again' ? 'restart' : 'lobby' });
});
$('join').querySelector('form')!.addEventListener('submit', e => {
  e.preventDefault(); code = $<HTMLInputElement>('code').value.trim().toUpperCase(); name = $<HTMLInputElement>('name').value.trim(); token = store.get(`seat-${code}`); link.open();
});
void loadWords('classic').then(w => {
  words = w; title(); panel = new Panel($('panel'), w, a => cmd({ c: 'act', seat: -1, a, moves: shown!.moves }));
  $<HTMLInputElement>('code').value = code; $<HTMLInputElement>('name').value = name; show('join'); (code ? $('name') : $('code')).focus();
  token = code ? store.get(`seat-${code}`) : ''; if (token) link.open();
}, gone);
