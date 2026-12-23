import qrcode from 'qrcode-generator';
import { N } from '../engine/board.ts';
import { actor, deedsOf, fortune, tideLevel } from '../engine/engine.ts';
import type { Event, State } from '../engine/types.ts';
import { eventMs } from '../room/pace.ts';
import { PRESETS, type Command, type PresetId, type View } from '../room/room.ts';
import { badge, coins, describe, esc } from '../ui/look.ts';
import { Panel } from '../ui/panel.ts';
import { drawBoard, drawBoats, drawDeeds, placeBoat } from './boardview.ts';
import { listen, moveFocus } from './input.ts';
import { connect, type Link } from './link.ts';
import { play, sound, wake } from './sound.ts';

const $ = (id: string) => document.getElementById(id)!;
const board = $('board') as unknown as SVGElement;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
let view: View | null = null, invite = '', busy = false, menuOpen = false, boatsFor = '';
const queue: View[] = [];
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));

function fit() { document.documentElement.style.setProperty('--k', String(innerWidth <= 1000 ? document.documentElement.clientWidth / 1920 : Math.min(innerWidth / 1920, innerHeight / 1080))); }
addEventListener('resize', fit); fit();
let noteTimer = 0;
function note(text: string, keep = false) {
  $('note').textContent = text; $('note').hidden = !text; clearTimeout(noteTimer);
  if (!keep) noteTimer = window.setTimeout(() => { $('note').hidden = true; }, 3500);
}

// ---- Showing what happened, one event at a time ----
const pips = [[], [4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]];
const die = (n: number) => `<svg viewBox="0 0 100 100"><rect x="4" y="4" width="92" height="92" rx="20" fill="#fff6e0" stroke="#22303a" stroke-width="5"/>${pips[n].map(p => `<circle cx="${26 + (p % 3) * 24}" cy="${26 + Math.floor(p / 3) * 24}" r="9" fill="#d63d28"/>`).join('')}</svg>`;
const setDice = (a: number, b: number) => { $('dice').innerHTML = die(a) + die(b); };
function headline(text: string, card = false) { $('headline').textContent = text; $('headline').className = card ? 'card' : ''; }
function feed(text: string) {
  const li = document.createElement('li'); li.textContent = text; $('feed').prepend(li);
  while ($('feed').children.length > 5) $('feed').lastChild!.remove();
}
async function showEvent(e: Event, names: string[], pace: number) {
  const ms = eventMs(e) * pace, text = describe(e, names);
  headline(text, e.e === 'card');
  if (!['turn', 'move', 'dice'].includes(e.e)) feed(text);
  switch (e.e) {
    case 'dice':
      play.dice(); $('dice').className = 'roll';
      for (let k = 0; k < 5 && !calm; k++) { setDice(1 + ((k * 5 + 2) % 6), 1 + ((k * 7 + 4) % 6)); await wait(ms * 0.12); }
      $('dice').className = ''; setDice(...e.dice); await wait(ms * 0.4); return;
    case 'move':
      if (e.how === 'sail' && !calm) {
        const steps = (e.to - e.from + N) % N || N;
        for (let k = 1; k <= steps; k++) { placeBoat(board, e.p, (e.from + k) % N); play.step(); await wait((ms - 200 * pace) / steps); }
        await wait(200 * pace); return;
      }
      placeBoat(board, e.p, e.to); if (e.how === 'fog') play.horn(); break;
    case 'turn': if (e.tide) play.horn(); break;
    case 'pay': e.from < 0 ? play.coin() : play.pay(); break;
    case 'deed': case 'traded': play.coin(); break;
    case 'build': play.build(); break;
    case 'over': play.win(); break;
  }
  await wait(ms);
}
async function pump() {
  if (busy) return;
  busy = true;
  while (queue.length) {
    const v = queue.shift()!;
    if (v.game) {
      hideAll(); ensureBoats(v.game);
      const pace = queue.length > 3 ? 0.25 : 1;
      if (v.events.length) $('local').hidden = true;
      for (const e of v.events) await showEvent(e, v.game.players.map(p => p.name), pace);
    }
    view = v;
    if (!queue.length || v.events.length) render(v);
  }
  busy = false;
}
function hideAll() { $('lobby').hidden = true; $('standings').hidden = $('scene').hidden = false; }
function ensureBoats(s: State) {
  const key = s.players.map(p => p.name + p.out).join('|');
  if (key === boatsFor) return;
  boatsFor = key; drawBoats(board, s.players.flatMap((p, i) => (p.out ? [] : [i]))); s.players.forEach((_, i) => placeBoat(board, i, (view?.game ?? s).players[i]?.pos ?? 0));
}

// ---- The resting picture ----
const local = new Panel($('local'), a => view && link.send({ c: 'act', seat: actor(view.game!), a }));
function render(v: View) {
  const s = v.game;
  drawDeeds(board, s);
  board.querySelector<SVGElement>('#island')!.style.display = s ? '' : 'none';
  if (!s) { boatsFor = ''; drawBoats(board, []); $('standings').hidden = $('scene').hidden = $('local').hidden = true; lobby(v); if (menuOpen) menu(); return; }
  hideAll(); ensureBoats(s); s.players.forEach((p, i) => placeBoat(board, i, p.pos));
  const now = actor(s), rank = s.players.map((_, i) => i).sort((a, b) => fortune(s, b) - fortune(s, a));
  $('standings').innerHTML = s.players.map((p, i) => {
    const seat = v.seats[i], state = p.out ? 'Aground' : seat.kind === 'phone' && !seat.online ? 'Phone away' : p.fog ? 'In the fog' : `${deedsOf(s, i).length} deed${deedsOf(s, i).length === 1 ? '' : 's'}`;
    return `<div class="cap ${i === now ? 'now' : ''} ${p.out ? 'out' : ''}">${badge(i, 40)}<b>${esc(p.name)}</b><strong>${coins(p.cash)}</strong><small>${state}${p.flares ? ', has a flare' : ''}</small><small>${p.out ? '' : `Fortune ${coins(fortune(s, i))}${rank[0] === i ? ', leading' : ''}`}</small></div>`;
  }).join('');
  const every = s.config.tideEvery, next = every ? every - ((s.round - 1) % every) : 0;
  $('top').innerHTML = `<span>Round <b>${s.round}${s.config.roundCap ? ` of ${s.config.roundCap}` : ''}</b></span><span>Tolls <b>+${25 * tideLevel(s)}%</b>${every ? `, tide rises in ${next}` : ''}</span>${s.config.fairPot ? `<span>Night Fair purse <b>${s.pot}</b></span>` : ''}`;
  if (!$('dice').innerHTML) setDice(...s.dice);
  board.querySelectorAll('.glow').forEach(x => x.classList.remove('glow'));
  if (s.phase.k === 'buy' || s.phase.k === 'auction') board.querySelector(`#edge${s.phase.space}`)!.classList.add('glow');
  const seat = v.seats[now];
  if (s.phase.k === 'over') headline(`${s.players[s.phase.winner].name} wins! ${s.phase.reason}`);
  else headline(`${s.players[now].name}${seat.kind === 'bot' || seat.auto ? ' is thinking' : seat.kind === 'phone' ? seat.online ? ', check your phone' : ' has lost connection' : ', your move'}`);
  const couch = seat?.kind === 'couch' && !seat.auto;
  $('local').hidden = !couch;
  if (couch) { local.update(v, now); if (!$('local').contains(document.activeElement) && !menuOpen) focusFirst($('local')); }
  if (s.phase.k === 'over' && !menuOpen) openMenu();
}
const focusFirst = (root: HTMLElement) => root.querySelector<HTMLElement>('button.main:not(:disabled),button:not(:disabled)')?.focus({ preventScroll: true });
const cmd = (c: Command) => `data-c="${esc(JSON.stringify(c))}"`;

function lobby(v: View) {
  const el = $('lobby'), had = (document.activeElement as HTMLElement)?.dataset?.c, room = v.seats.length < 6; el.hidden = false;
  const kinds = { phone: 'Phone', couch: 'Controller or remote', bot: '' };
  let left = `<h1>Lantern Quay</h1><p>Buy piers, light lanterns, and collect tolls before the tide comes in.</p>`;
  if (invite) {
    const qr = qrcode(0, 'M'); qr.addData(invite); qr.make();
    left += `<div class="code">${esc(v.code)}</div><div class="qr">${qr.createSvgTag({ scalable: true, margin: 0 })}</div><p>Scan to play with your phone, or open <b>${esc(invite.replace(/^https?:\/\//, ''))}</b></p>`;
  } else left += '<p style="margin-top:14px">Pass a controller, remote or mouse around the sofa, or press A / ✕ on a second controller to join with it.</p>';
  el.innerHTML = `<div>${left}</div><div><ul>${v.seats.map((s, i) => `<li>${badge(i, 36)}<b>${esc(s.name)}<small>${s.kind === 'bot' ? `Computer, ${s.skill}` : s.pad >= 0 ? `Controller ${s.pad + 1}` : kinds[s.kind]}</small></b><button aria-label="Remove ${esc(s.name)}" ${cmd({ c: 'remove', seat: i })}>×</button></li>`).join('')}${Array.from({ length: 6 - v.seats.length }, () => '<li class="empty">Empty seat</li>').join('')}</ul>
    <div class="opts"><button ${room ? '' : 'disabled'} ${cmd({ c: 'addCouch', name: `Captain ${v.seats.length + 1}`, pad: -1 })}>Add me<small>On this screen</small></button>${(['easy', 'steady', 'sharp'] as const).map(k => `<button ${room ? '' : 'disabled'} ${cmd({ c: 'addBot', skill: k })}>Add computer<small>${k[0].toUpperCase() + k.slice(1)}</small></button>`).join('')}</div>
    <h3>Game length</h3><div class="opts">${(Object.keys(PRESETS) as PresetId[]).map(k => `<button class="${k === v.preset ? 'on' : ''}" ${cmd({ c: 'preset', id: k })}>${PRESETS[k].label}<small>${PRESETS[k].note}</small></button>`).join('')}</div>
    <h3>House rules</h3><div class="opts" style="grid-template-columns:1fr 1fr"><button class="${v.auctions ? 'on' : ''}" ${cmd({ c: 'rule', rule: 'auctions', on: !v.auctions })}>Auctions ${v.auctions ? 'on' : 'off'}<small>Refused deeds are sold to the highest bidder</small></button><button class="${v.fairPot ? 'on' : ''}" ${cmd({ c: 'rule', rule: 'fairPot', on: !v.fairPot })}>Night Fair purse ${v.fairPot ? 'on' : 'off'}<small>Land there to collect all dues paid so far</small></button>
    <button class="main go" ${v.seats.length < 2 ? 'disabled' : ''} ${cmd({ c: 'start' })}>${v.seats.length < 2 ? 'Add at least two captains' : 'Set sail'}</button></div></div>`;
  if (!menuOpen) ([...el.querySelectorAll<HTMLElement>('[data-c]')].find(b => b.dataset.c === had) ?? el.querySelector<HTMLElement>('.go:not(:disabled)') ?? el.querySelector<HTMLElement>('.opts button'))?.focus({ preventScroll: true });
}
function openMenu() { menuOpen = true; menu(); focusFirst($('menu')); }
function closeMenu() { menuOpen = false; $('menu').hidden = true; focusFirst($(view?.game ? 'local' : 'lobby')); }
function menu() {
  const g = view?.game, over = g?.phase.k === 'over'; $('menu').hidden = false;
  const standings = over && g ? `<h2>${esc(g.players[(g.phase as { winner: number }).winner].name)} wins!</h2>${g.players.map((p, i) => i).sort((a, b) => fortune(g, b) - fortune(g, a)).map(i => `<div>${badge(i, 26)} <b>${esc(g.players[i].name)}</b> ${coins(fortune(g, i))}</div>`).join('')}` : '<h2>Menu</h2>';
  const seats = g && !over ? view!.seats.flatMap((s, i) => (s.kind === 'bot' || g.players[i].out ? [] : [`<button ${cmd({ c: 'auto', seat: i, on: !s.auto })}>${s.auto ? `Give ${esc(s.name)} back control` : `Let the computer play for ${esc(s.name)}`}</button>`])).join('') : '';
  $('menu').innerHTML = `${standings}${over ? `<button class="main" ${cmd({ c: 'lobby' })}>Play again</button>` : ''}<button data-m="close" class="${over ? '' : 'main'}">${over ? 'Look at the board' : 'Keep playing'}</button><button data-m="sound">Sound ${sound.on ? 'on' : 'off'}</button><button data-m="full">Full screen</button>${seats}${g && !over ? '<button class="warn" data-m="end">End this game</button>' : ''}`;
}
document.addEventListener('click', e => {
  wake();
  const b = (e.target as Element).closest<HTMLElement>('[data-c],[data-m],#menubtn'); if (!b) return;
  if (b.id === 'menubtn') { menuOpen ? closeMenu() : openMenu(); return; }
  if (b.dataset.c) { const c = JSON.parse(b.dataset.c) as Command; if (menuOpen) closeMenu(); link.send(c); return; }
  if (b.dataset.m === 'close') closeMenu();
  else if (b.dataset.m === 'sound') { sound.on = !sound.on; menu(); }
  else if (b.dataset.m === 'full') { document.documentElement.requestFullscreen?.().catch(() => note('Full screen is not available here')); closeMenu(); }
  else if (b.dataset.m === 'end') { if (b.dataset.sure) { closeMenu(); link.send({ c: 'lobby' }); } else { b.dataset.sure = '1'; b.textContent = 'Press again to end the game for everyone'; } }
});

// ---- Controllers and remotes ----
const area = () => (menuOpen ? $('menu') : view?.game ? $('local') : $('lobby'));
/** In a game, a controller that belongs to one captain may only act on that captain's turn. */
function allowed(pad: number) {
  if (menuOpen || !view?.game || pad < 0) return true;
  const owner = view.seats[actor(view.game)]?.pad ?? -1;
  return owner === pad || (owner < 0 && !view.seats.some(s => s.pad === pad));
}
listen({
  dir: (d, pad) => { if (allowed(pad)) moveFocus(area(), d); },
  press: pad => {
    wake();
    if (view && !view.game && pad >= 0 && !view.seats.some(s => s.pad === pad)) { link.send({ c: 'addCouch', name: `Captain ${view.seats.length + 1}`, pad }); return; }
    if (!allowed(pad)) return;
    const a = document.activeElement as HTMLElement; if (area().contains(a)) a.click(); else focusFirst(area());
  },
  back: pad => { if (menuOpen) closeMenu(); else if (!allowed(pad) || $('local').hidden || !local.back()) openMenu(); },
  menu: () => (menuOpen ? closeMenu() : openMenu()),
});

drawBoard(board); board.querySelector<SVGElement>('#island')!.style.display = 'none'; drawDeeds(board, null);
$('standings').hidden = $('scene').hidden = true;
const link: Link = connect({ view: v => { queue.push(v); void pump(); }, invite: u => { invite = u; }, note });
