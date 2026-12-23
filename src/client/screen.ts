import { BOARD, GROUPS, groupSpaces } from '../engine/board.ts';
import { actor, deedsOf, ownsGroup, worth } from '../engine/engine.ts';
import type { Event, State } from '../engine/types.ts';
import type { RecentGame, ToClient } from '../table/protocol.ts';
import type { Command, View } from '../table/table.ts';
import type { MakeLook, Words } from './contract.ts';
import { listen, moveFocus } from './input.ts';
import { Link, loadWords, myGames, redeem, store } from './link.ts';
import { Panel, deedCard } from './panel.ts';
import { badge, chip, describe, esc, nameOf, say } from './say.ts';
import { answer, gameList, gone, isPhone, knockList, linkCard, privateLink, qr, roomCard, seatList, shareCard, upToDate } from './shared.ts';
import { play, sound, useSounds, wake } from './sound.ts';
import { Board3D } from './three/board.ts';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
let view: View | null = null, words: Words, board: Board3D | null = null, invite = '', busy = false, menuOpen = false, pieces = '', recent: RecentGame[] = [], cash: number[] = [], looking: number | null = null, designs = ['classic'], noteTimer = 0;
/** Opened the table here, joined it from here, or only watching. */
let mode: 'host' | 'guest' | 'watch' | '' = '', table = '', token = '', name = store.get('name'), knocks: { id: number; name: string; seat: number }[] = [], pass = '', sheet: '' | 'share' | 'invite' | 'private' = '';
const queue: View[] = [];
/** The player whose controls belong on this screen: your own, or on a shared screen whoever's turn it is. */
function mine(v: View): number {
  if (mode !== 'host') return v.you; const now = v.game ? actor(v.game) : -1, here = v.seats.flatMap((s, i) => (s.kind === 'screen' && !s.auto ? [i] : []));
  return here.length === 1 ? here[0] : here.includes(now) ? now : -1;
}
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
      if (v.game) { const fresh = !view?.game; $('lobby').hidden = true; crew(v); if (fresh || !cash.length) cash = v.game.players.map(p => p.cash); if (fresh) { view = v; fit(); } if (queue.length > 8) v.events = []; if (v.events.length) { if (view && mine(view) >= 0 && mine(view) === mine(v)) $('local').classList.add('busy'); else $('local').hidden = true; $('away').hidden = true; for (const e of v.events) await showEvent(e, v); } }
      view = v; if (!queue.length || v.events.length) render(v);
    } catch (e) { console.error(e); }
    link.send({ m: 'shown', seq: v.seq, idle: document.hidden || calm });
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
    const seat = v.seats[i], state = p.out ? say(words, 's-out') : !seat.online ? 'Away' : seat.auto ? 'Computer is playing' : p.jail ? say(words, 's-jail') : `Worth ${words.money(worth(s, i))}`;
    const sets = GROUPS.map((_, g) => { const n = groupSpaces(g).filter(j => s.deeds[j].owner === i).length; return n ? `<i class="${ownsGroup(s, i, g) ? 'full' : ''}" style="background:${words.groups[g].color}">${n}</i>` : ''; }).join('') + (['station', 'utility'] as const).map(k => { const list = deedsOf(s, i).filter(j => BOARD[j].kind === k); return list.length ? `<i style="background:${k === 'station' ? words.kinds.stationColor : words.kinds.utilityColor}">${list.length}</i>` : ''; }).join('');
    return `<div class="${i === now ? 'now' : ''} ${p.out ? 'out' : ''}">${badge(words, seat.token)}<b>${esc(nameOf(words, seat))}</b><strong>${words.money(p.cash)}</strong><small>${esc(state)}</small><span>${sets}</span></div>`;
  }).join('');
}
function info(v: View) {
  const s = v.game!, ph = s.phase, space = looking ?? (ph.k === 'buy' || (ph.k === 'auction' && ph.lot === 'deed') ? ph.space : null), who = names(v), couch = !$('local').hidden && looking === null; let html = space !== null && !couch ? deedCard(words, space, s, who) : '';
  if (ph.k === 'trade' && looking === null && mine(v) !== actor(s)) { const list = (x: typeof ph.give) => [...x.deeds.map(i => chip(words, i) + esc(words.spaces[i])), ...(x.cash ? [words.money(x.cash)] : []), ...(x.passes ? [`${x.passes} × ${esc(say(words, 'pass-card'))}`] : [])].map(t => `<li>${t}</li>`).join(''); html = `<div class="deed two"><div><h4>${esc(who[ph.from])} gives</h4><ul>${list(ph.give)}</ul></div><div><h4>${esc(who[ph.to])} gives</h4><ul>${list(ph.get)}</ul></div></div>`; }
  $('info').innerHTML = html; board?.highlight(space);
}
/** The player to move is not here. Say how to go on, instead of only waiting. */
function away(v: View, now: number) {
  const s = v.seats[now], el = $('away'), was = el.hidden; el.hidden = !s || s.online || s.auto; if (el.hidden) return; const who = esc(nameOf(words, s)), alone = !v.seats.some(x => x.kind !== 'bot' && x.online);
  el.innerHTML = `${mode === 'host' ? qr(invite) : ''}<div><h3>${who} is away</h3><p>${mode === 'host' ? `Scan to come back, or enter <b>${esc(v.code)}</b>. ` : ''}${alone ? 'The game is saved, and waits.' : 'The computer plays for them soon, until they are back.'}</p></div>${mode === 'host' && s.kind === 'phone' ? `<button class="main" ${c({ c: 'sit', seat: now })}>Play for ${who} on this screen</button>` : ''}${mode === 'watch' ? '' : `<button ${c({ c: 'auto', seat: now, on: true })}>Let the computer play for ${who}</button>`}`;
  if (was && !menuOpen && $('local').hidden) focusFirst(el);
}
const local = new Panel($('local'), null as unknown as Words, a => view?.game && link.cmd({ c: 'act', seat: mine(view), a, moves: view.moves }));
function render(v: View) {
  const s = v.game; $('menubtn').hidden = false; $('away').hidden = true; const stopped = !!s && !!v.room.paused, room = $('room'), newly = room.hidden; room.hidden = !stopped; if (stopped) { room.innerHTML = `<div>${roomCard(words, v)}<button data-m="copy">Copy the link for friends</button></div>`; if (newly && !menuOpen) focusFirst(room); } $('players').hidden = $('side').hidden = !s;
  if (!s) { cash = []; pieces = ''; board?.players([]); board?.sync(null, [], -1); board?.highlight(null); fit(); $('feed').innerHTML = ''; lobby(v); if (menuOpen) menu(); return; }
  $('lobby').hidden = true; cash = s.players.map(p => p.cash); crew(v); drawPlayers(v); const now = actor(s), seat = v.seats[now], who = names(v), ph = s.phase, me = mine(v), my = me >= 0 && !stopped;
  $('local').hidden = !my; if (my) { local.update(v, me, v.seats[me].auto ? `<div class="acts"><button class="main" ${c({ c: 'auto', seat: me, on: false })}>The computer is playing for you. Take over</button></div>` : ''); if (!menuOpen && !$('local').contains(document.activeElement)) focusFirst($('local')); }
  if (board) { board.speed = 1; board.sync(s, colors(v), now); if (now < 0 || queue.length === 0) board.home(); } looking = null; info(v); if (!stopped) away(v, now);
  if (stopped) headline('Paused');
  else if (ph.k === 'over') { headline(say(words, 'e-over', { p: who[ph.winner] })); if (!menuOpen) openMenu(); }
  else if (ph.k === 'auction') headline(`${ph.leader < 0 ? say(words, 'h-no-bid') : say(words, 'h-bid', { p: who[ph.leader], n: words.money(ph.bid) })}. ${who[now]}'s bid`);
  else headline(`${who[now]}${now === me ? ', your move' : seat.kind === 'bot' || seat.auto ? ' is thinking' : !seat.online ? ' is away' : mode === 'host' && seat.kind === 'phone' && !seat.board ? ', look at your phone' : '\'s turn'}`);
}
const focusFirst = (root: HTMLElement) => (root.querySelector<HTMLElement>('button.main:not(:disabled)') ?? root.querySelector<HTMLElement>('button:not(:disabled)'))?.focus({ preventScroll: true });
const c = (x: Command) => `data-c="${esc(JSON.stringify(x))}"`;

function lobby(v: View) {
  const el = $('lobby'), typing = document.activeElement?.id === 'name' ? (document.activeElement as HTMLInputElement).value : null, had = (document.activeElement as HTMLElement)?.dataset?.k, full = v.seats.length >= 8; el.hidden = false;
  el.innerHTML = `<div class="hello"><h1>${esc(words.title)}</h1><p>${esc(words.tagline)}</p><div class="invite">${qr(invite)}<div><small>Scan to play on your phone, or go to</small><b>${esc(location.host)}</b><small>and enter</small><strong>${esc(v.code)}</strong></div></div><p>Playing from different places? Send your friends this link. On a computer they see the board too.</p><button data-m="copy">Copy the link</button></div>
    <div class="setup"><h2>Players</h2>${v.seats.length ? seatList(words, v, v.you) : '<p>Nobody is here yet. Two to eight can play.</p>'}
    ${mode === 'host' && !full ? `<form class="line" data-f="me"><input id="name" maxlength="14" placeholder="Your name" aria-label="Your name" value="${esc(v.seats.some(s => s.kind === 'screen') ? '' : name)}"><button data-k="me">Play on this screen</button></form>` : ''}${v.host ? `<div class="adds">${(['easy', 'steady', 'sharp'] as const).map(k => `<button data-k="${k}" ${full ? 'disabled' : ''} ${c({ c: 'addBot', skill: k })}>Add computer<small>${k[0].toUpperCase() + k.slice(1)}</small></button>`).join('')}</div>` : ''}
    ${v.host && designs.length > 1 ? `<h3>Design</h3><div class="adds">${designs.map(d => `<button data-k="d-${d}" class="${d === v.design ? 'on' : ''}" ${c({ c: 'design', id: d })}>${esc(d[0].toUpperCase() + d.slice(1))}</button>`).join('')}</div>` : ''}
    ${v.host ? `<button data-k="go" class="main big" ${v.seats.length < 2 ? 'disabled' : ''} ${c({ c: 'start' })}>${v.seats.length < 2 ? 'Waiting for another player' : 'Start the game'}</button>` : '<p>The host starts the game.</p>'}
    ${mode === 'host' && recent.length ? `<h3>Pick up an earlier game</h3>${recent.slice(0, 3).map(g => `<button data-k="${g.id}" class="old" ${c({ c: 'reopen', id: g.id })}>${g.seats.map(s => badge(words, s.token)).join('')}<span>${esc(g.seats.map(s => s.name || words.tokens[s.token].name).join(', '))}<small>${g.status === 'finished' ? 'Finished' : 'Stopped'} in round ${g.round}</small></span></button>`).join('')}` : ''}</div>`;
  if (typing !== null && $('name')) { ($('name') as HTMLInputElement).value = typing; $('name').focus(); } else if (!menuOpen) ([...el.querySelectorAll<HTMLElement>('[data-k]:not(:disabled)')].find(b => b.dataset.k === had) ?? el.querySelector<HTMLElement>('.main:not(:disabled)') ?? el.querySelector<HTMLElement>('.adds button'))?.focus({ preventScroll: true });
}
const own = () => privateLink(view!.code, mode === 'host', mode === 'host' ? saved().key ?? '' : token);
function openMenu() { menuOpen = true; sheet = ''; menu(); focusFirst($('menu')); }
function closeMenu() { menuOpen = false; $('menu').hidden = true; focusFirst(area()); }
function menu() {
  const v = view, g = v?.game, over = g?.phase.k === 'over', el = $('menu'); if (!v) return; el.hidden = false;
  const last = over && g ? `<h2>${esc(say(words, 'e-over', { p: names(v)[(g.phase as { winner: number }).winner] }))}</h2>` : '<h2>Menu</h2>';
  if (sheet) {
    el.innerHTML = `<div>${sheet === 'share' ? `${shareCard(pass)}<button data-m="private">Show a private link to keep</button>` : sheet === 'invite' ? linkCard('Invite friends', invite, `Friends scan this, or open the link. You let them in. The code is <b>${esc(v.code)}</b>.`, 'data-m="copy"') : linkCard('Your private link', own(), 'It always brings you back to your place, on any device. Keep it to yourself: whoever has it can play as you.', 'data-m="copyown"')}<button data-m="close" class="main">Done</button></div>`; return;
  }
  const seats = g && !over ? v.seats.flatMap((s, i) => (s.kind === 'bot' || g.players[i].out || !(v.host || i === v.you) ? [] : [`<button ${c({ c: 'auto', seat: i, on: !s.auto })}>${s.auto ? `Give control back to ${esc(nameOf(words, s))}` : `Let the computer play for ${esc(nameOf(words, s))}`}</button><button class="warn" data-twice="${esc(say(words, 'h-quit', { p: nameOf(words, s) }))}" ${c({ c: 'surrender', seat: i })}>Surrender for ${esc(nameOf(words, s))}</button>`])).join('') : '', plays = mode !== 'watch';
  el.innerHTML = `<div>${last}${over && v.host ? `<button class="main" ${c({ c: 'restart' })}>Play again</button><button ${c({ c: 'lobby' })}>Change players</button>` : ''}<button data-m="close" class="${over && v.host ? '' : 'main'}">${over ? 'Look at the board' : g ? 'Keep playing' : 'Close'}</button><button data-m="invite">Invite friends</button>${plays ? '<button data-m="share">Use another device too</button>' : ''}<div class="two"><button data-m="sound">Sound ${sound.on ? 'on' : 'off'}</button><button data-m="full">Full screen</button></div>${seats}${g && !over && mode === 'host' && !v.room.paused ? `<button ${c({ c: 'pause' })}>Pause the game</button>` : ''}${g && !over && v.host ? '<button data-m="restart">Restart with the same players</button><button class="warn" data-m="end">Stop this game</button><small>A stopped game can be picked up again for a day.</small>' : ''}<button data-m="leave">Go to the start page</button><p>Table <b>${esc(v.code)}</b></p></div>`;
}
// ---- Before there is a table ----
const hello = () => `<div class="hello"><h1>${esc(words.title)}</h1><p>${esc(words.tagline)}</p></div>`;
/** Start a game, join one, or go back to one. */
async function start(error = '') {
  await design('classic'); view = null; fit(); const el = $('lobby'), games = await myGames().catch(() => []); el.hidden = false; $('menubtn').hidden = true;
  el.innerHTML = `${hello()}<div class="setup"><h2>Play</h2><button class="main big" data-m="host">Start a new game</button>${gameList(words, games.slice(0, 4))}<hr><h3>Join a game</h3><form class="line" data-f="code"><input id="code" class="code" maxlength="7" autocomplete="off" spellcheck="false" placeholder="Code" aria-label="Code"><button>Join</button></form><p>Enter the four letters from your friend. To carry on a game from another device, enter its six numbers.</p></div>`;
  if (error) note(error); focusFirst(el);
}
/** Someone followed a link on a computer. Ask who they are. */
async function ask(error = '') {
  await design('classic'); view = null; fit(); const el = $('lobby'); el.hidden = false; $('menubtn').hidden = true; $('players').hidden = $('side').hidden = true;
  el.innerHTML = `${hello()}<div class="setup"><h2>Join table ${esc(table)}</h2><form class="line" data-f="join"><input id="name" maxlength="14" autocomplete="nickname" placeholder="Your name" aria-label="Your name" value="${esc(name)}"><button class="main">Take a seat</button></form><p>The host lets you in. Then you see the board here, and play only for yourself.</p><hr><button data-m="watch">Only watch</button><button data-m="home">Go to the start page</button></div>`;
  $('name').focus(); if (error) note(error);
}
function open(m: typeof mode) { mode = m; link.open(); }
document.addEventListener('submit', e => {
  e.preventDefault(); wake(); const f = e.target as HTMLFormElement, value = f.querySelector('input')!.value.trim();
  if (f.dataset.f === 'me') { store.set('name', name = value); f.querySelector('input')!.blur(); link.cmd({ c: 'addSeat', name: value || `Player ${view!.seats.length + 1}`, pad: -1 }); }
  else if (f.dataset.f === 'join') { if (!value) { $('name').focus(); return; } name = value; open('guest'); }
  else { const x = value.replace(/\s/g, '').toUpperCase(); if (/^\d{6}$/.test(x)) void redeem(x, false).then(r => ('to' in r ? go(r.to) : note(words.errors[r.error]))); else if (/^[A-Z]{4}$/.test(x)) location.href = `/play/${x}`; else note(words.errors['no-table']); }
});
/** Opens a page, also when it is the one we are on. */
function go(to: string) { if (to === location.pathname + location.search) location.reload(); else location.href = to; }
document.addEventListener('click', e => {
  wake(); const b = (e.target as Element).closest<HTMLElement>('[data-c],[data-m],[data-admit],[data-refuse],[data-go],#menubtn'); if (!b) return;
  if (b.dataset.admit || b.dataset.refuse) { link.send(answer(b)); return; }
  if (b.dataset.go) { const code = b.dataset.code!; if (b.dataset.go === 'seat') go(`/play/${code}`); else { store.set('table', JSON.stringify({ code, key: store.get(`host-${code}`) })); open('host'); } return; }
  if (b.id === 'menubtn') { menuOpen ? closeMenu() : openMenu(); return; }
  if (b.dataset.twice && !b.dataset.sure) { b.dataset.sure = '1'; b.textContent = b.dataset.twice; return; }
  if (b.dataset.c) { if (menuOpen) closeMenu(); link.cmd(JSON.parse(b.dataset.c)); return; }
  const m = b.dataset.m, twice = (text: string, then: () => void) => { if (b.dataset.sure) { closeMenu(); then(); } else { b.dataset.sure = '1'; b.textContent = text; } };
  if (m === 'close') closeMenu(); else if (m === 'sound') { sound.on = !sound.on; menu(); }
  else if (m === 'full') { (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.())?.catch(() => note('Full screen is not available here')); closeMenu(); }
  else if (m === 'end') twice('Press again to stop the game for everyone', () => link.cmd({ c: 'lobby' })); else if (m === 'restart') twice('Press again to start over', () => link.cmd({ c: 'restart' })); 
  else if (m === 'copy') navigator.clipboard.writeText(invite).then(() => note('Link copied. Send it to your friends'), () => note(invite, true));
  else if (m === 'share') link.send({ m: 'share', secret: mode === 'host' ? saved().key ?? '' : token, name });
  else if (m === 'leave') { store.set('table', ''); go('/'); }
  else if (m === 'private' || m === 'invite') { sheet = m; menu(); focusFirst($('menu')); }
  else if (m === 'copyown') navigator.clipboard.writeText(own()).then(() => note('Private link copied'), () => note('Copying is not possible in this browser'));
  else if (m === 'home') go('/'); else if (m === 'host') { store.set('table', ''); open('host'); } else if (m === 'watch') open('watch');
});

// ---- Controllers, remotes and keys ----
const area = () => (menuOpen ? $('menu') : !$('knocks').hidden && !(view?.game && !view.room.paused) ? $('knocks') : !$('room').hidden ? $('room') : view?.game ? $($('away').hidden ? 'local' : 'away') : $('lobby'));
/** In a game, a controller that belongs to one player may only act on that player's turn. */
function allowed(pad: number) { if (menuOpen || !view?.game || pad < 0 || mode !== 'host') return true; const owner = view.seats[mine(view)]?.pad ?? -1; return owner === pad || (owner < 0 && !view.seats.some(s => s.pad === pad)); }
listen({
  dir: (d, pad) => { if (allowed(pad)) moveFocus(area(), d); },
  press: pad => {
    wake(); if (mode === 'host' && view && !view.game && !menuOpen && pad >= 0 && !view.seats.some(s => s.pad === pad)) { link.cmd({ c: 'addSeat', name: `Player ${view.seats.length + 1}`, pad }); return; }
    if (!allowed(pad)) return; const a = document.activeElement as HTMLElement; if (area().contains(a)) a.click(); else focusFirst(area());
  },
  back: pad => { if (menuOpen) closeMenu(); else if (view && (!allowed(pad) || $('local').hidden || !local.back())) openMenu(); },
  menu: () => (menuOpen ? closeMenu() : view && openMenu()),
});

const saved = () => { try { return JSON.parse(store.get('table') || '{}') as { code?: string; key?: string }; } catch { return {}; } };
let watching = '';
const link = new Link(() => (mode === 'host' ? { m: 'host', ...saved() } : mode === 'watch' ? { m: 'watch', code: table } : { m: 'join', code: table, name, token, rejoin: !!token, board: true }), (m: ToClient) => {
  if (m.m === 'hosted') { upToDate(m.version); invite = m.url; if (m.code !== view?.code) { view = null; cash = []; } store.set('table', JSON.stringify({ code: m.code, key: m.key })); store.set(`host-${m.code}`, m.key); }
  else if (m.m === 'joined') { upToDate(m.version); note(''); table = m.code; token = m.token; invite = `${location.origin}/join/${m.code}`; if (token) { store.set(`seat-${m.code}`, token); store.set('code', m.code); store.set('name', name); } }
  else if (m.m === 'knocking') note('Waiting for the host to let you in…', true);
  else if (m.m === 'gone') { link.stop(); if (token) store.set(`seat-${table}`, ''); if (store.get('code') === table) store.set('code', ''); token = ''; void ask(words.errors[m.code]); }
  else if (m.m === 'shared') { pass = m.pass; sheet = 'share'; menu(); focusFirst($('menu')); }
  else if (m.m === 'view') { knocks = m.knocks; $('knocks').innerHTML = knockList(words, m.v, knocks); { const fresh = $('knocks').hidden && knocks.length; $('knocks').hidden = !knocks.length; if (fresh) { play('bid'); if (!menuOpen && !(m.v.game && !m.v.room.paused) && document.activeElement?.tagName !== 'INPUT') focusFirst($('knocks')); } } const kind = `${m.v.code}${m.v.status}`; if (!m.v.game && kind !== watching) link.send({ m: 'recent' }); watching = kind; queue.push(m.v); void pump(); }
  else if (m.m === 'recent') { recent = m.games; if (view && !view.game) lobby(view); }
  else if (m.m === 'error' && words) { if (mode !== 'host' && !view) { link.stop(); void ask(words.errors[m.code]); return; } note(words.errors[m.code]); local.free(); }
}, up => note(up ? '' : 'Reconnecting…', !up));
fit();
// A phone that opens the plain address wants its seat, not a second big screen. The join page links back here.
const [, page, wanted] = location.pathname.split('/');
if (page !== 'play' && isPhone() && !location.search.includes('screen')) location.replace('/join');
else void fetch('/designs.json').then(r => r.json()).then(async d => {
  designs = d; await design('classic');
  if (page === 'play') { table = decodeURIComponent(wanted ?? '').toUpperCase().slice(0, 4); token = store.get(`seat-${table}`); if (token) open('guest'); else await ask(); }
  else if (saved().key) { store.set(`host-${saved().code}`, saved().key!); open('host'); } else await start();
}).catch(gone);
// For automatic checks of the picture.
Object.assign(window, { game: { state: () => view, info: () => board?.info(), idle: () => !busy && !queue.length, board: () => board } });
