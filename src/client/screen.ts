import qrcode from 'qrcode-generator';
import { BOARD, GROUPS, groupSpaces } from '../engine/board.ts';
import { actor, deedsOf, ownsGroup, worth } from '../engine/engine.ts';
import type { Event, State } from '../engine/types.ts';
import type { RecentGame, ToClient } from '../table/protocol.ts';
import type { Command, View } from '../table/table.ts';
import type { MakeLook, Words } from './contract.ts';
import { listen, moveFocus } from './input.ts';
import { Link, loadWords, store } from './link.ts';
import { Panel, deedCard } from './panel.ts';
import { badge, chip, describe, esc, nameOf, say } from './say.ts';
import { gone, seatList, upToDate } from './shared.ts';
import { play, sound, useSounds, wake } from './sound.ts';
import { Board3D } from './three/board.ts';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
let view: View | null = null, words: Words, board: Board3D | null = null, invite = '', busy = false, menuOpen = false, pieces = '', recent: RecentGame[] = [], cash: number[] = [], looking: number | null = null, designs = ['classic'], noteTimer = 0;
const queue: View[] = [];
/** Several updates are waiting, so hurry. */
const rush = () => (queue.length > 3 ? 6 : queue.length > 1 ? 1.8 : 1);
const wait = (ms: number) => (document.hidden ? Promise.resolve() : new Promise(r => setTimeout(r, ms / rush())));
const colors = (v: View) => v.seats.map(s => words.tokens[s.token].color), names = (v: View) => v.seats.map(s => nameOf(words, s));
function note(text: string, keep = false) { $('note').textContent = text; $('note').hidden = !text; clearTimeout(noteTimer); if (!keep) noteTimer = window.setTimeout(() => { $('note').hidden = true; }, 3500); }

function fit() {
  const w = innerWidth, h = innerHeight, narrow = w < h * 1.15, rem = Math.max(narrow ? 13 : 11.5, Math.min(w / (narrow ? 50 : 120), h / 67.5)); document.documentElement.style.fontSize = rem + 'px'; document.body.classList.toggle('narrow', narrow);
  if (!board) return; const game = !!view?.game;
  board.resize(w, h, narrow ? { x: 0, y: game ? rem * 9 : 0, w, h: game ? h * 0.46 : h } : game ? { x: rem * 21, y: rem, w: w - rem * 49, h: h - rem * 2 } : { x: 0, y: 0, w, h });
}
addEventListener('resize', fit);
const born = Date.now();
function reload() { const again = () => { if (!document.hidden) location.reload(); }; document.addEventListener('visibilitychange', again); setTimeout(again, Math.max(500, 5000 - (Date.now() - born))); }
async function design(id: string) {
  if (words?.id === id && board) return;
  words = await loadWords(id); document.title = words.title; useSounds(words); local.w = words; board?.stop(); board = null; pieces = '';
  const old = $('board'), el = old.cloneNode() as HTMLCanvasElement; old.replaceWith(el);
  const url = `/designs/${id}/scene.js`, make = (await import(url)).default as MakeLook; let b: Board3D;
  try { b = new Board3D(el, await make(words), calm); } catch (e) { console.error(e); note('This browser cannot show 3D. Try a current Chrome, Edge, Safari or Firefox.', true); return; }
  // A sleeping computer can lose the picture. Loading the page again brings it back, and the game is on the server.
  el.addEventListener('webglcontextlost', () => { if (board === b) reload(); });
  board = b; fit(); await b.start(); fit();
  el.addEventListener('click', e => { if (!view?.game) return; const i = b.pick(e.clientX, e.clientY); looking = i !== null && 'price' in BOARD[i] && i !== looking ? i : null; if (!busy) info(view); });
}

// ---- Showing what happened, one event at a time ----
function headline(text: string) { $('say').textContent = text; }
function feed(text: string) { const li = document.createElement('li'); li.textContent = text; $('feed').prepend(li); while ($('feed').children.length > 30) $('feed').lastChild!.remove(); }
function money(p: number, change: number) {
  if (p < 0 || cash[p] === undefined) return; cash[p] += change; const el = $('players').children[p]; if (!el) return;
  el.querySelector('strong')!.textContent = words.money(cash[p]); const f = document.createElement('em'); f.className = change < 0 ? 'less' : 'more'; f.textContent = (change < 0 ? '−' : '+') + words.money(Math.abs(change)); el.append(f); setTimeout(() => f.remove(), 1600);
}
async function showCard(deck: number, text: string) {
  const d = words.decks[deck], el = $('card'); el.innerHTML = `<div style="--c:${d.color}"><h3>${esc(d.name)}</h3><p>${esc(text)}</p></div>`; el.hidden = false; play('card'); await wait(1500 + text.length * 32); el.hidden = true;
}
async function showEvent(e: Event, v: View) {
  const s = v.game!, who = names(v), b = board, text = describe(words, e, who, s); if (b) b.speed = rush();
  if (e.e !== 'card') headline(text); if (!['turn', 'dice', 'bid', 'pass', 'between'].includes(e.e)) feed(text);
  switch (e.e) {
    case 'turn': mark(e.p); play('turn'); await wait(500); return;
    case 'dice': if (b) await b.roll(e.dice, () => play('dice', 0.6 + Math.random() * 0.4)); await wait(550); return;
    case 'move': if (e.how === 'jail') play('jail'); if (b) await b.move(e.p, e.to, e.how, () => play('step')); await wait(250); return;
    case 'card': await showCard(e.deck, text); return;
    case 'pay': money(e.from, -e.amount); money(e.to, e.amount); play(e.from < 0 ? 'gain' : 'pay'); await wait(900); return;
    case 'deed': play('gain'); money(e.p, -e.price); await wait(900); return;
    case 'won': money(e.p, -e.price); await wait(900); return;
    case 'build': play('build'); if (b) await b.build(s, e.space, colors(v)); await wait(250); return;
    case 'bid': play('bid'); await wait(450); return;
    case 'pass': await wait(350); return;
    case 'over': play('win'); await wait(1200); return;
    default: await wait(800);
  }
}
async function pump() {
  if (busy) return; busy = true;
  while (queue.length) {
    const v = queue.shift()!;
    try {
      await design(v.design);
      if (v.game) { const fresh = !view?.game; $('lobby').hidden = true; crew(v); if (fresh || !cash.length) cash = v.game.players.map(p => p.cash); if (fresh) { view = v; fit(); } if (v.events.length) { $('local').hidden = $('away').hidden = true; for (const e of v.events) await showEvent(e, v); } }
      view = v; if (!queue.length || v.events.length) render(v);
    } catch (e) { console.error(e); }
    link.send({ m: 'shown', seq: v.seq });
  }
  busy = false;
}
/** Sets out the pieces when the players change. */
function crew(v: View) { const key = v.seats.map(s => s.token).join() + ':' + v.game!.players.length; if (key === pieces || !board) return; pieces = key; board.players(v.seats.map(s => s.token)); board.sync(view?.game && v.events.length ? { ...v.game!, players: v.game!.players.map((p, i) => ({ ...p, pos: view!.game!.players[i]?.pos ?? 0 })) } : v.events.length ? { ...v.game!, players: v.game!.players.map(p => ({ ...p, pos: 0 })) } : v.game, colors(v), -1); drawPlayers(v); }

// ---- The resting picture ----
function mark(p: number) { [...$('players').children].forEach((el, i) => el.classList.toggle('now', i === p)); }
function drawPlayers(v: View) {
  const s = v.game!, now = actor(s);
  $('players').innerHTML = s.players.map((p, i) => {
    const seat = v.seats[i], state = p.out ? say(words, 's-out') : seat.kind === 'phone' && !seat.online ? 'Phone away' : seat.auto ? 'Computer is playing' : p.jail ? say(words, 's-jail') : `Worth ${words.money(worth(s, i))}`;
    const sets = GROUPS.map((_, g) => { const n = groupSpaces(g).filter(j => s.deeds[j].owner === i).length; return n ? `<i class="${ownsGroup(s, i, g) ? 'full' : ''}" style="background:${words.groups[g].color}">${n}</i>` : ''; }).join('') + (['station', 'utility'] as const).map(k => { const list = deedsOf(s, i).filter(j => BOARD[j].kind === k); return list.length ? `<i style="background:${k === 'station' ? words.kinds.stationColor : words.kinds.utilityColor}">${list.length}</i>` : ''; }).join('');
    return `<div class="${i === now ? 'now' : ''} ${p.out ? 'out' : ''}">${badge(words, seat.token)}<b>${esc(nameOf(words, seat))}</b><strong>${words.money(p.cash)}</strong><small>${esc(state)}</small><span>${sets}</span></div>`;
  }).join('');
}
function info(v: View) {
  const s = v.game!, ph = s.phase, space = looking ?? (ph.k === 'buy' || (ph.k === 'auction' && ph.lot === 'deed') ? ph.space : null), who = names(v), couch = !$('local').hidden && looking === null; let html = space !== null && !couch ? deedCard(words, space, s, who) : '';
  if (ph.k === 'trade' && !couch && looking === null) { const list = (x: typeof ph.give) => [...x.deeds.map(i => chip(words, i) + esc(words.spaces[i])), ...(x.cash ? [words.money(x.cash)] : []), ...(x.passes ? [`${x.passes} × ${esc(say(words, 'pass-card'))}`] : [])].map(t => `<li>${t}</li>`).join(''); html = `<div class="deed two"><div><h4>${esc(who[ph.from])} gives</h4><ul>${list(ph.give)}</ul></div><div><h4>${esc(who[ph.to])} gives</h4><ul>${list(ph.get)}</ul></div></div>`; }
  $('info').innerHTML = html; board?.highlight(space);
}
const code = (text: string) => { const q = qrcode(0, 'M'); q.addData(text); q.make(); return `<div class="qr">${q.createSvgTag({ scalable: true, margin: 0 })}</div>`; };
/** The player to move has lost their phone. Say how to go on, instead of only waiting. */
function away(v: View, now: number) {
  const s = v.seats[now], el = $('away'), was = el.hidden; el.hidden = !s || s.kind !== 'phone' || s.online || s.auto; if (el.hidden) return; const who = esc(nameOf(words, s));
  el.innerHTML = `${code(invite || location.href)}<div><h3>${who}'s phone is away</h3><p>Scan to come back, or enter <b>${esc(v.code)}</b>. The game is saved.</p></div><button class="main" ${c({ c: 'sit', seat: now })}>Play for ${who} on this screen</button><button ${c({ c: 'auto', seat: now, on: true })}>Let the computer play for ${who}</button>`;
  if (was && !menuOpen) focusFirst(el);
}
const local = new Panel($('local'), null as unknown as Words, a => view?.game && link.cmd({ c: 'act', seat: actor(view.game), a, moves: view.moves }));
function render(v: View) {
  const s = v.game; $('menubtn').hidden = false; $('away').hidden = true; $('players').hidden = $('side').hidden = !s;
  if (!s) { cash = []; pieces = ''; board?.players([]); board?.sync(null, [], -1); board?.highlight(null); fit(); $('feed').innerHTML = ''; lobby(v); if (menuOpen) menu(); return; }
  $('lobby').hidden = true; cash = s.players.map(p => p.cash); crew(v); drawPlayers(v); const now = actor(s), seat = v.seats[now], who = names(v), ph = s.phase, my = seat?.kind === 'screen' && !seat.auto;
  $('local').hidden = !my; if (my) { local.update(v, now); if (!menuOpen && !$('local').contains(document.activeElement)) focusFirst($('local')); }
  if (board) { board.speed = 1; board.sync(s, colors(v), now); if (now < 0 || queue.length === 0) board.home(); } looking = null; info(v); away(v, now);
  if (ph.k === 'over') { headline(say(words, 'e-over', { p: who[ph.winner] })); if (!menuOpen) openMenu(); }
  else if (ph.k === 'auction') headline(`${ph.leader < 0 ? say(words, 'h-no-bid') : say(words, 'h-bid', { p: who[ph.leader], n: words.money(ph.bid) })}. ${who[now]}'s bid`);
  else headline(`${who[now]}${seat.kind === 'bot' || seat.auto ? ' is thinking' : seat.kind === 'phone' ? (seat.online ? ', look at your phone' : ', come back to play') : ', your move'}`);
}
const focusFirst = (root: HTMLElement) => (root.querySelector<HTMLElement>('button.main:not(:disabled)') ?? root.querySelector<HTMLElement>('button:not(:disabled)'))?.focus({ preventScroll: true });
const c = (x: Command) => `data-c="${esc(JSON.stringify(x))}"`;

function lobby(v: View) {
  const el = $('lobby'), had = (document.activeElement as HTMLElement)?.dataset?.k, full = v.seats.length >= 8; el.hidden = false;
  el.innerHTML = `<div class="hello"><h1>${esc(words.title)}</h1><p>${esc(words.tagline)}</p><div class="invite">${code(invite || location.href)}<div><small>Scan to play on your phone, or go to</small><b>${esc(invite.replace(/^https?:\/\//, '').replace(/\/join\/.*/, '/join'))}</b><small>and enter</small><strong>${esc(v.code)}</strong></div></div></div>
    <div class="setup"><h2>Players</h2>${v.seats.length ? seatList(words, v, -1) : '<p>Nobody is here yet. Two to eight can play.</p>'}
    <div class="adds"><button data-k="me" ${full ? 'disabled' : ''} ${c({ c: 'addSeat', name: `Player ${v.seats.length + 1}`, pad: -1 })}>Add a player<small>On this screen</small></button>${(['easy', 'steady', 'sharp'] as const).map(k => `<button data-k="${k}" ${full ? 'disabled' : ''} ${c({ c: 'addBot', skill: k })}>Add computer<small>${k[0].toUpperCase() + k.slice(1)}</small></button>`).join('')}</div>
    ${designs.length > 1 ? `<h3>Design</h3><div class="adds">${designs.map(d => `<button data-k="d-${d}" class="${d === v.design ? 'on' : ''}" ${c({ c: 'design', id: d })}>${esc(d[0].toUpperCase() + d.slice(1))}</button>`).join('')}</div>` : ''}
    <button data-k="go" class="main big" ${v.seats.length < 2 ? 'disabled' : ''} ${c({ c: 'start' })}>${v.seats.length < 2 ? 'Add at least two players' : 'Start the game'}</button>
    ${recent.length ? `<h3>Pick up an earlier game</h3>${recent.slice(0, 3).map(g => `<button data-k="${g.id}" class="old" ${c({ c: 'reopen', id: g.id })}>${g.seats.map(s => badge(words, s.token)).join('')}<span>${esc(g.seats.map(s => s.name || words.tokens[s.token].name).join(', '))}<small>${g.status === 'finished' ? 'Finished' : 'Stopped'} in round ${g.round}</small></span></button>`).join('')}` : ''}</div>`;
  if (!menuOpen) ([...el.querySelectorAll<HTMLElement>('[data-k]:not(:disabled)')].find(b => b.dataset.k === had) ?? el.querySelector<HTMLElement>('.main:not(:disabled)') ?? el.querySelector<HTMLElement>('.adds button'))?.focus({ preventScroll: true });
}
function openMenu() { menuOpen = true; menu(); focusFirst($('menu')); }
function closeMenu() { menuOpen = false; $('menu').hidden = true; focusFirst(area()); }
function menu() {
  const v = view, g = v?.game, over = g?.phase.k === 'over', el = $('menu'); if (!v) return; el.hidden = false;
  const last = over && g ? `<h2>${esc(say(words, 'e-over', { p: names(v)[(g.phase as { winner: number }).winner] }))}</h2>` : '<h2>Menu</h2>';
  const seats = g && !over ? v.seats.flatMap((s, i) => (s.kind === 'bot' || g.players[i].out ? [] : [`<button ${c({ c: 'auto', seat: i, on: !s.auto })}>${s.auto ? `Give control back to ${esc(nameOf(words, s))}` : `Let the computer play for ${esc(nameOf(words, s))}`}</button>`])).join('') : '';
  el.innerHTML = `<div>${last}${over ? `<button class="main" ${c({ c: 'restart' })}>Play again</button><button ${c({ c: 'lobby' })}>Change players</button>` : ''}<button data-m="close" class="${over ? '' : 'main'}">${over ? 'Look at the board' : g ? 'Keep playing' : 'Close'}</button><button data-m="sound">Sound ${sound.on ? 'on' : 'off'}</button><button data-m="full">Full screen</button>${seats}${g && !over ? '<button data-m="restart">Restart with the same players</button><button class="warn" data-m="end">Stop this game</button><small>A stopped game can be picked up again for a day.</small>' : ''}${g ? '' : '<button data-m="new">Open a new table</button>'}<p>Table <b>${esc(v.code)}</b></p></div>`;
}
document.addEventListener('click', e => {
  wake(); const b = (e.target as Element).closest<HTMLElement>('[data-c],[data-m],#menubtn'); if (!b) return;
  if (b.id === 'menubtn') { menuOpen ? closeMenu() : openMenu(); return; }
  if (b.dataset.c) { if (menuOpen) closeMenu(); link.cmd(JSON.parse(b.dataset.c)); return; }
  const m = b.dataset.m, twice = (text: string, then: () => void) => { if (b.dataset.sure) { closeMenu(); then(); } else { b.dataset.sure = '1'; b.textContent = text; } };
  if (m === 'close') closeMenu(); else if (m === 'sound') { sound.on = !sound.on; menu(); }
  else if (m === 'full') { (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.())?.catch(() => note('Full screen is not available here')); closeMenu(); }
  else if (m === 'end') twice('Press again to stop the game for everyone', () => link.cmd({ c: 'lobby' })); else if (m === 'restart') twice('Press again to start over', () => link.cmd({ c: 'restart' })); else if (m === 'new') { store.set('table', ''); location.reload(); }
});

// ---- Controllers, remotes and keys ----
const area = () => (menuOpen ? $('menu') : view?.game ? $($('away').hidden ? 'local' : 'away') : $('lobby'));
/** In a game, a controller that belongs to one player may only act on that player's turn. */
function allowed(pad: number) { if (menuOpen || !view?.game || pad < 0) return true; const owner = view.seats[actor(view.game)]?.pad ?? -1; return owner === pad || (owner < 0 && !view.seats.some(s => s.pad === pad)); }
listen({
  dir: (d, pad) => { if (allowed(pad)) moveFocus(area(), d); },
  press: pad => {
    wake(); if (view && !view.game && !menuOpen && pad >= 0 && !view.seats.some(s => s.pad === pad)) { link.cmd({ c: 'addSeat', name: `Player ${view.seats.length + 1}`, pad }); return; }
    if (!allowed(pad)) return; const a = document.activeElement as HTMLElement; if (area().contains(a)) a.click(); else focusFirst(area());
  },
  back: pad => { if (menuOpen) closeMenu(); else if (!allowed(pad) || $('local').hidden || !local.back()) openMenu(); },
  menu: () => (menuOpen ? closeMenu() : openMenu()),
});

const saved = () => { try { return JSON.parse(store.get('table') || '{}') as { code?: string; key?: string }; } catch { return {}; } };
let watching = '';
const link = new Link(() => ({ m: 'host', ...saved() }), (m: ToClient) => {
  if (m.m === 'hosted') { upToDate(m.version); invite = m.url; if (m.code !== view?.code) { view = null; cash = []; } store.set('table', JSON.stringify({ code: m.code, key: m.key })); }
  else if (m.m === 'view') { const kind = `${m.v.code}${m.v.status}`; if (!m.v.game && kind !== watching) link.send({ m: 'recent' }); watching = kind; queue.push(m.v); void pump(); }
  else if (m.m === 'recent') { recent = m.games; if (view && !view.game) lobby(view); }
  else if (m.m === 'error' && words) { note(words.errors[m.code]); local.free(); }
}, up => note(up ? '' : 'Reconnecting…', !up));
fit();
// A phone that opens the plain address wants its seat, not a second big screen. The join page links back here.
const phone = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 600 && !location.search.includes('screen');
if (phone) location.replace('/join'); else void fetch('/designs.json').then(r => r.json()).then(async d => { designs = d; link.open(); }).catch(gone);
// For automatic checks of the picture.
Object.assign(window, { game: { state: () => view, info: () => board?.info(), idle: () => !busy && !queue.length, board: () => board } });
