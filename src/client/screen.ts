import { BOARD, GROUPS, groupSpaces } from '../engine/board.ts';
import { actor, bidding, deedsOf, ownsGroup, worth } from '../engine/engine.ts';
import type { Event, Phase, Side } from '../engine/types.ts';
import type { RecentGame, ToClient } from '../table/protocol.ts';
import { PACES, type Command, type Pace, type View } from '../table/table.ts';
import { clip, type Line, type RemarkKey, type SceneModule, type Words } from './contract.ts';
import { listen, moveFocus } from './input.ts';
import { Link, designFile, loadSounds, loadWords, myGames, redeem, store } from './link.ts';
import { Panel, bidState, deedCard } from './panel.ts';
import { Stick } from './throw.ts';
import { Picker } from './pick.ts';
import type { Lineup } from './three/cast.ts';
import { badge, chip, describe, esc, nameOf, say } from './say.ts';
import { answer, gameList, gone, isPhone, knockList, linkCard, privateLink, qr, roomCard, seatList, shareCard, upToDate } from './shared.ts';
import { PARTS, hush, lead, play, playMusic, sound, speak, tune, useSounds, voices, wake, type Part } from './sound.ts';
import { Chooser, Patience, Story, type Cue } from './story.ts';
import { Board3D } from './three/board.ts';
import { MOTIONS, type Motion, type Stage } from './three/stage.ts';
import { Table3D } from './three/table3d.ts';

declare const VERSION: string;
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
let view: View | null = null, words: Words, board: Stage | null = null, invite = '', busy = false, menuOpen = false, pieces = '', recent: RecentGame[] = [], cash: number[] = [], looking: number | null = null, designs = ['classic'], noteTimer = 0;
/** Opened the table here, joined it from here, or only watching. */
let mode: 'host' | 'guest' | 'watch' | '' = '', table = '', token = '', name = store.get('name'), knocks: { id: number; name: string; seat: number }[] = [], pass = '', sheet: '' | 'share' | 'invite' | 'private' | 'settings' | 'music' | 'adults' | 'game' = '';
/** This page is the board inside a phone's page: only the board, who has what, and what is happening. */
const inside = self !== top; let asleep = false, laid = false;
const queue: View[] = [];
/** The player whose controls belong on this screen: your own, or on a shared screen whoever's turn it is. */
function mine(v: View): number {
  if (mode !== 'host') return v.you; const now = v.game ? actor(v.game) : -1, here = v.seats.flatMap((s, i) => (s.kind === 'screen' && !s.auto ? [i] : []));
  return here.length === 1 ? here[0] : here.includes(now) ? now : -1;
}
const wait = (ms: number): Promise<unknown> => (document.hidden ? Promise.resolve() : board ? board.run(ms) : new Promise(r => setTimeout(r, ms)));
const SPEED: Record<Pace, number> = { relaxed: 1, brisk: 1.6, fast: 2.6 };
// How this screen shows the game. It is remembered on this computer. A computer that asks for less motion still shows what happens, but the camera holds still.
const less = matchMedia('(prefers-reduced-motion: reduce)').matches;
let motion: Motion = MOTIONS.find(m => m === store.get('motion')) ?? (less ? 'reduced' : 'full'), flat = store.get('look') === '2d', shown = '', hasSolid = false;
let skipping = false, skipped = false, hurry = false, said = false, built = 0, tradeTimer = 0, since = 0;
function setMotion(m: Motion) { motion = m; document.body.classList.toggle('still', m === 'off'); if (board) board.motion = m; }
const names = (v: View) => v.seats.map(s => nameOf(words, s));
function note(text: string, keep = false) { $('note').textContent = text; $('note').hidden = !text; clearTimeout(noteTimer); if (!keep) noteTimer = window.setTimeout(() => { $('note').hidden = true; }, 3500); }

function fit() {
  const w = innerWidth, h = innerHeight, narrow = w < h * 1.15, rem = Math.max(narrow ? 13 : 11.5, Math.min(w / (narrow ? 50 : 120), h / 67.5)); document.documentElement.style.fontSize = rem + 'px'; document.body.classList.toggle('narrow', narrow);
  if (!board) return; const game = !!view?.game;
  if (inside) {
    const list = $('players').getBoundingClientRect(), say = $('say'), gap = rem * 0.4; if (narrow) say.style.top = `${list.bottom + gap}px`; else say.style.top = ''; const line = say.getBoundingClientRect();
    const box = !game ? { x: 0, y: 0, w, h } : narrow ? { x: 0, y: line.bottom + gap, w, h: h - line.bottom - gap } : { x: list.right, y: 0, w: line.left - list.right, h }; board.resize(w, h, box); return;
  }
  board.resize(w, h, narrow ? { x: 0, y: game ? rem * 9 : 0, w, h: game ? h * 0.46 : h } : game ? { x: rem * 21, y: rem, w: w - rem * 49, h: h - rem * (flat ? 2 : 4) } : { x: 0, y: 0, w, h });
}
addEventListener('resize', fit);
const born = Date.now();
function reload() { const again = () => { if (!document.hidden) location.reload(); }; document.addEventListener('visibilitychange', again); setTimeout(again, Math.max(500, 5000 - (Date.now() - born))); }
async function design(id: string) {
  if (words?.id === id && board && shown === `${id}${flat}`) return;
  words = await loadWords(id); document.title = words.title; { const s = await loadSounds(id); useSounds(words, s); chooser = s.talk && !inside ? new Chooser(s.talk, { get: () => store.get('heard'), set: x => store.set('heard', x) }, () => sound.adults) : null; } local.w = words; board?.stop(); board = null; pieces = ''; shown = `${id}${flat}`; $('whole').hidden = true;
  const old = $('board'), el = old.cloneNode() as HTMLCanvasElement; old.replaceWith(el);
  // The dice on the board can be picked up and thrown as well. Then it is not a turn of the table, or a press on a space.
  let grabbed = false; el.addEventListener('pointerdown', e => { grabbed = !e.button && !busy && !menuOpen && local.rolls && !!board?.onDice(e.clientX, e.clientY); if (grabbed) { e.stopImmediatePropagation(); local.hand.start(e); } });
  const url = designFile(id, 'scene.js'); let b: Stage;
  try {
    const scene = await import(url) as SceneModule; hasSolid = !!scene.solid; const solid = !flat && !!scene.solid; document.body.classList.toggle('solid', solid);
    if (solid) { const t = new Table3D(el, $('tags'), await scene.solid!(words), play); t.onpick = look; t.onturn = on => { $('whole').hidden = !on && !inside; }; $('whole').onclick = () => { if (inside) closer(t, !t.close); else t.reset(); }; if (inside) { t.phone = true; $('whole').hidden = false; closer(t, true); } b = t; }
    else { const f = new Board3D(el, await scene.default(words), play); el.addEventListener('click', e => { if (!grabbed) look(f.pick(e.clientX, e.clientY)); }); b = f; }
  } catch (e) { console.error(e); note('This browser cannot show 3D. Try a current Chrome, Edge, Safari or Firefox.', true); return; }
  // A sleeping computer can lose the picture. Loading the page again brings it back, and the game is on the server.
  el.addEventListener('webglcontextlost', () => { if (board === b) reload(); });
  board = b; setMotion(motion); fit(); await b.start(); fit(); b.rest();
}
const closer = (t: Table3D, on: boolean) => { t.nearer(on); $('whole').textContent = on ? 'Whole board' : 'Closer'; };
/** Someone pressed a space: show its deed, or put it away. */
function look(i: number | null) { if (!view?.game) return; looking = i !== null && 'price' in BOARD[i] && i !== looking ? i : null; if (!busy) info(view); }
/** Draws the game again after this screen's view was changed. In the middle of something, that happens by itself with the next update. */
async function redraw() { if (busy || !view) return; busy = true; try { await design(view.design); render(view); } finally { busy = false; } if (queue.length) void pump(); }

// ---- Showing what happened, one event at a time ----
function headline(text: string) { $('say').textContent = text; }
function feed(text: string) { const li = document.createElement('li'); li.textContent = text; $('feed').prepend(li); while ($('feed').children.length > 30) $('feed').lastChild!.remove(); }
function money(p: number, change: number) {
  if (p < 0 || cash[p] === undefined) return; cash[p] += change; const el = $('players').children[p]; if (!el) return;
  el.querySelector('strong')!.textContent = words.money(cash[p]); const f = document.createElement('em'); f.className = change < 0 ? 'less' : 'more'; f.textContent = (change < 0 ? '−' : '+') + words.money(Math.abs(change)); el.append(f); setTimeout(() => f.remove(), 1600);
}
async function showCard(deck: number, text: string) {
  const d = words.decks[deck], el = $('card'); el.innerHTML = `<div style="--c:${d.color}"><h3>${esc(d.name)}</h3><p>${esc(text)}</p></div>`; el.hidden = false; play('card'); await wait(2200 + text.length * 42); el.hidden = true;
}
/** The trade spotlight: who, what each gives, and then it changes hands. When the host would rather not wait for it, it stays at the side while the game goes on. */
async function showTrade(v: View, t: Extract<Phase, { k: 'trade' }>) {
  const who = names(v), side = v.room.trades === 'side', el = $('trade'), one = (i: number, x: Side) => `<div><h3>${badge(words, v.seats[i].token)}${esc(who[i])}</h3><small>gives</small><ul>${gives(x)}</ul></div>`;
  const flip = !!board && board.sideOf(t.from) > board.sideOf(t.to), a = one(t.from, t.give), b = one(t.to, t.get); el.innerHTML = `<h2>Trade agreed</h2>${flip ? b + a : a + b}`; el.classList.toggle('aside', side); clearTimeout(tradeTimer); play('card');
  if (side) { el.hidden = false; tradeTimer = window.setTimeout(() => { el.hidden = true; }, 9000); await wait(600); return; }
  el.hidden = skipping || hurry; await (board?.trade(t.from, t.to, t.give, t.get, words.money) ?? wait(5000)); el.hidden = true;
}
/** Computer players have opinions: one remark a turn at most, only about things that matter to them, and the game never waits for it. Every screen picks the same one. */
function remark(v: View, p: number, k: RemarkKey) { const list = words.remarks?.[k]; if (said || !list?.length || p < 0 || v.seats[p].kind !== 'bot' || skipping || hurry) return; said = true; board?.speak(p, list[(v.moves + p) % list.length]); }
// The commentators. The game never waits for them, and they only talk where their volume is up: at first, that is the screen that opened the table.
let story = new Story(), chooser: Chooser | null = null, round = 0;
function comment(cue: Cue | null, piece: number) {
  if (cue?.when === 'start') chooser?.begin();
  if (!cue || !chooser || skipping || hurry || !voices.on) return; const lines = chooser.pick(cue.when, piece, voices.now, voices.busy); if (lines) void tell(lines);
}
async function tell(lines: Line[]) { const ch = chooser!, at = await speak(lines.map(l => designFile(l.folder ?? words.id, `talk/${clip(l)}`))); if (at !== null) ch.done(at); }
// Reminders for a player who has not rolled or has not ended their turn. They stop as soon as somebody does something.
const patience = new Patience(); let nagging = false;
function stir() { patience.touch(voices.now); if (nagging) hush(); }
function remind() {
  const v = view, s = v?.game, k = s?.phase.k, what = k === 'roll' ? 'roll' : k === 'manage' ? 'end' : null, p = s ? actor(s) : -1, seat = v?.seats[p];
  const idle = !v || !what || !seat || seat.kind === 'bot' || seat.auto || !seat.online || v.room.paused || busy || queue.length || document.hidden, n = patience.due(idle ? '' : `${v.moves}/${what}/${p}`, voices.now);
  if (menuOpen || voices.busy || !voices.on) { patience.touch(voices.now); return; }
  const lines = n >= 0 && chooser ? chooser.nudge(what!, seat!.token, n) : null; if (lines) { nagging = true; void tell(lines).finally(() => { nagging = false; }); }
}
setInterval(remind, 500); for (const e of ['pointerdown', 'keydown']) addEventListener(e, stir, true);
/** Straight to the next turn. Only on this screen: others see everything in their own time. */
function skip(on: boolean) { skipping = on; if (on) { skipped = true; hush(); $('trade').hidden = true; } board?.jump(on || hurry || asleep); $('skip').classList.toggle('on', on); $('skip').textContent = on ? 'Skipping this turn' : 'Skip'; }
/** This screen has fallen behind the others, so catch up. */
function keepUp(v: View) { const behind = queue.filter(q => q.events.length).length; hurry = behind > 2; if (board) { board.speed = SPEED[v.room.pace ?? 'relaxed'] * (behind > 1 ? 1.8 : 1); board.jump(skipping || hurry || asleep); } }

async function showEvent(e: Event, v: View, before: View | null, row: number) {
  const s = v.game!, who = names(v), b = board, text = describe(words, e, who, s); if (e.e === 'turn') { said = false; built = 0; if (skipping) skip(false); } keepUp(v);
  if (e.e !== 'card') headline(text); if (!['turn', 'dice', 'bid', 'pass', 'between'].includes(e.e)) feed(text);
  if (s.round < round) story = new Story(); round = s.round; // the same players started again
  if (chooser) { const deal = before?.game?.phase, cue = story.see(e, s, deal?.k === 'trade' ? deal : null); comment(cue, v.seats[cue?.p ?? -1]?.token ?? -1); }
  switch (e.e) {
    case 'turn': mark(e.p); play('turn'); void b?.focus(e.p); await wait(1200); return;
    case 'dice': await b?.roll(e.p, e.dice, v.moves * 7919 + v.code.charCodeAt(0) * 31 + v.code.charCodeAt(3), e.how); return;
    case 'move': if (e.how === 'jail') { play('jail'); remark(v, e.p, 'jail'); } await b?.move(e.p, e.to, e.how); return;
    case 'card': await (b ? b.draw(e.deck, () => showCard(e.deck, text)) : showCard(e.deck, text)); return;
    case 'pay': {
      money(e.from, -e.amount); if (e.from >= 0) play('pay'); const flat = !(b instanceof Table3D); if (flat) { money(e.to, e.amount); if (e.from < 0) play('gain'); }
      await b?.pay(e.from, e.to, e.amount, words.money(e.amount), row > 0); if (!flat) { money(e.to, e.amount); if (e.to >= 0) play('gain'); }
      if (e.amount >= 50) { if (e.why === 'rent') remark(v, e.to, 'gloat'); remark(v, e.from, 'ouch'); } return;
    }
    case 'deed': $('info').innerHTML = ''; b?.highlight(null); play('gain'); money(e.p, -e.price); await b?.pay(e.p, -1, e.price, words.money(e.price)); await b?.give(e.space, e.p); remark(v, e.p, 'buy'); return;
    case 'won': money(e.p, -e.price); await b?.pay(e.p, -1, e.price, words.money(e.price)); return;
    case 'build': { const cost = (cash[e.p] ?? 0) - s.players[e.p].cash; if (cost > 0) money(e.p, -cost); play('build'); if (!built) remark(v, e.p, 'build'); await b?.build(s, e.space, built++ > 0); return; }
    case 'traded': { const t = before?.game?.phase; if (t?.k === 'trade') await showTrade(v, t); else await wait(1300); return; }
    case 'bid': play('bid'); await wait(700); return;
    case 'pass': case 'leave': await wait(500); return;
    case 'over': play('win'); await wait(1500); return;
    default: await wait(1300);
  }
}
/** The board puts itself together before the first turn, and goes over when somebody has had enough. The game itself knows nothing of it. */
async function upheaval(v: View, fresh: boolean) {
  if (!board) return; if (v.moves === 0 && v.events.length) { if (!fresh) board.sync(v.game!, -1); if (board.open) { $('skip').hidden = false; since = Date.now(); await board.open(); } return; } if (fresh) return;
  const before = view?.room.flips ?? [], who = (v.room.flips ?? []).findIndex((n, i) => n > (before[i] ?? 0)), f = words.flip; if (who < 0 || !f || !board.flip || queue.length > 2) return;
  const n = v.room.flips!.reduce((a, b) => a + b, 0), text = f.said[n % f.said.length].replace('{p}', nameOf(words, v.seats[who])); headline(text); feed(text); $('skip').hidden = false; since = Date.now(); await board.flip(n);
}
async function pump() {
  if (busy) return; busy = true;
  while (queue.length) {
    const v = queue.shift()!;
    try {
      await design(v.design);
      if (v.game) { const fresh = !view?.game; $('lobby').hidden = true; crew(v); if (fresh || !cash.length) cash = v.game.players.map(p => p.cash); if (fresh) { story = new Story(); view = v; fit(); } if (queue.length > 8) v.events = []; await upheaval(v, fresh); if (v.events.length) { if (view && mine(view) >= 0 && mine(view) === mine(v)) $('local').classList.add('busy'); else $('local').hidden = true; $('away').hidden = true; $('skip').hidden = false; since = Date.now(); const before = view; for (const [k, e] of v.events.entries()) await showEvent(e, v, before, k && v.events[k - 1].e === 'pay' && e.e === 'pay' ? k : 0); } }
      view = v; if (!queue.length || v.events.length) render(v);
    } catch (e) { console.error(e); }
    // `idle` keeps a screen that skips, or shows less, from hurrying the others.
    link.send({ m: 'shown', seq: v.seq, idle: document.hidden || skipped || flat || motion === 'off' }); if (!skipping) skipped = false;
  }
  busy = false; $('skip').hidden = true; if (view && shown !== `${view.design}${flat}`) void redraw();
}
/** Sets out the pieces when the players change. */
function crew(v: View) {
  const s = v.game!, key = v.seats.map(x => x.token + x.name).join() + ':' + s.players.length; if (key === pieces || !board) return; pieces = key;
  board.players(v.seats.map(x => ({ token: x.token, name: nameOf(words, x), color: words.tokens[x.token].color, ink: words.tokens[x.token].ink })));
  const was = view?.game, start = was && was.players.length === s.players.length ? was : { ...s, players: s.players.map(p => ({ ...p, pos: 0 })) }; board.sync(v.events.length ? start : s, -1); drawPlayers(v);
}

// ---- The resting picture ----
function mark(p: number) { [...$('players').children].forEach((el, i) => el.classList.toggle('now', i === p)); }
function drawPlayers(v: View) {
  const s = v.game!, now = actor(s);
  $('players').innerHTML = s.players.map((p, i) => {
    const seat = v.seats[i], sale = bidding(s, i), state = p.out ? say(words, 's-out') : sale ? bidState(words, s, i) : !seat.online ? 'Away' : seat.auto ? 'Computer is playing' : p.jail ? say(words, 's-jail') : `Worth ${words.money(worth(s, i))}`;
    const sets = GROUPS.map((_, g) => { const n = groupSpaces(g).filter(j => s.deeds[j].owner === i).length; return n ? `<i class="${ownsGroup(s, i, g) ? 'full' : ''}" style="background:${words.groups[g].color}">${n}</i>` : ''; }).join('') + (['station', 'utility'] as const).map(k => { const list = deedsOf(s, i).filter(j => BOARD[j].kind === k); return list.length ? `<i style="background:${k === 'station' ? words.kinds.stationColor : words.kinds.utilityColor}">${list.length}</i>` : ''; }).join('');
    return `<div class="${i === now ? 'now' : ''} ${p.out ? 'out' : ''} ${sale ? `q-${sale}` : ''}">${badge(words, seat.token)}<b>${esc(nameOf(words, seat))}</b><strong>${words.money(p.cash)}</strong><small>${esc(state)}</small><span>${sets}</span></div>`;
  }).join('');
}
const gives = (x: Side) => [...x.deeds.map(i => chip(words, i) + esc(words.spaces[i])), ...(x.cash ? [words.money(x.cash)] : []), ...(x.passes ? [`${x.passes} × ${esc(say(words, 'pass-card'))}`] : [])].map(t => `<li>${t}</li>`).join('');
function info(v: View) {
  const s = v.game!, ph = s.phase, space = looking ?? (ph.k === 'buy' || (ph.k === 'auction' && ph.lot === 'deed') ? ph.space : null), who = names(v), couch = !$('local').hidden && looking === null; let html = space !== null && !couch && !(inside && looking === null) ? deedCard(words, space, s, who) : '';
  if (ph.k === 'trade' && !inside && looking === null && mine(v) !== actor(s)) { html = `<div class="deed two"><div><h4>${esc(who[ph.from])} gives</h4><ul>${gives(ph.give)}</ul></div><div><h4>${esc(who[ph.to])} gives</h4><ul>${gives(ph.get)}</ul></div></div>`; }
  $('info').innerHTML = html; board?.highlight(space);
}
/** The player to move is not here. Say how to go on, instead of only waiting. */
function away(v: View, now: number) {
  const s = v.seats[now], el = $('away'), was = el.hidden; el.hidden = !s || s.online || s.auto; if (el.hidden) return; const who = esc(nameOf(words, s)), alone = !v.seats.some(x => x.kind !== 'bot' && x.online);
  el.innerHTML = `${mode === 'host' ? qr(invite) : ''}<div><h3>${who} is away</h3><p>${mode === 'host' ? `Scan to come back, or enter <b>${esc(v.code)}</b>. ` : ''}${alone ? 'The game is saved, and waits.' : 'The computer plays for them soon, until they are back.'}</p></div>${mode === 'host' && s.kind === 'phone' ? `<button class="main" ${c({ c: 'sit', seat: now })}>Play for ${who} on this screen</button>` : ''}${mode === 'watch' ? '' : `<button ${c({ c: 'auto', seat: now, on: true })}>Let the computer play for ${who}</button>`}`;
  if (was && !menuOpen && $('local').hidden) focusFirst(el);
}
const local = new Panel($('local'), null as unknown as Words, a => view?.game && link.cmd({ c: 'act', seat: mine(view), a, moves: view.moves }), (n, x, y) => { shake(n, x, y); link.send({ m: 'hold', n, x, y }); });
local.onflip = seat => link.cmd({ c: 'flip', seat });
/** The dice on the board move in the hand of whoever is about to throw, here or on their phone. */
function shake(n: number, x: number, y: number) { stir(); if (!busy && !queue.length) board?.hold(n, x, y); }
function render(v: View) {
  const s = v.game; $('menubtn').hidden = false; $('away').hidden = true; const stopped = !!s && !!v.room.paused, room = $('room'), newly = room.hidden; room.hidden = !stopped; if (stopped) { room.innerHTML = `<div>${roomCard(words, v)}<button data-m="copy">Copy the link for friends</button></div>`; if (newly && !menuOpen) focusFirst(room); } $('players').hidden = $('side').hidden = !s;
  if (!s) { cash = []; pieces = ''; board?.players([]); board?.sync(null, -1); board?.highlight(null); fit(); $('feed').innerHTML = ''; lobby(v); if (menuOpen) menu(); return; }
  $('lobby').hidden = true; if (lined) endLineup(); if (picking >= 0) closePick(); cash = s.players.map(p => p.cash); crew(v); drawPlayers(v); if (inside && !laid) { laid = true; fit(); } const now = actor(s), seat = v.seats[now], who = names(v), ph = s.phase, me = mine(v), my = me >= 0 && !stopped && !inside;
  $('local').hidden = !my; if (my) { local.update(v, me, v.seats[me].auto ? `<div class="acts"><button class="main" ${c({ c: 'auto', seat: me, on: false })}>The computer is playing for you. Take over</button></div>` : ''); if (!menuOpen && !$('local').contains(document.activeElement)) focusFirst($('local')); }
  const people = now >= 0 && seat.kind !== 'bot' && !seat.auto; if (!queue.length) hurry = false; if (people && skipping) skip(false);
  if (board) { board.sync(s, now); if (!queue.length) { if (now < 0) board.rest(); else if (people) void board.focus(now); } } advise(); looking = null; info(v); if (!stopped) away(v, now);
  if (stopped) headline('Paused');
  else if (ph.k === 'over') { headline(say(words, 'e-over', { p: who[ph.winner] })); if (!menuOpen && !inside) openMenu(); }
  else if (ph.k === 'auction') headline(`${ph.leader < 0 ? say(words, 'h-no-bid') : say(words, 'h-bid', { p: who[ph.leader], n: words.money(ph.bid) })}. ${who[now]}'s bid`);
  else headline(`${who[now]}${now === me ? ', your move' : seat.kind === 'bot' || seat.auto ? ' is thinking' : !seat.online ? ' is away' : mode === 'host' && seat.kind === 'phone' && !seat.board ? ', look at your phone' : '\'s turn'}`);
}
const focusFirst = (root: HTMLElement) => (root.querySelector<HTMLElement>('button.main:not(:disabled)') ?? root.querySelector<HTMLElement>('button:not(:disabled)'))?.focus({ preventScroll: true });
const c = (x: Command) => `data-c="${esc(JSON.stringify(x))}"`;

let earlier = false, offered = false;
/** The second step: the line-up has the whole screen, and under it who has chosen. */
function choice(v: View) {
  const done = (s: View['seats'][number]) => !!v.room.settled?.includes(s.token), people = v.seats.filter(s => s.kind !== 'bot'), n = people.filter(done).length, all = n === people.length;
  return `<div class="top"><h1>Choose your character</h1><p>${people.some(s => s.kind === 'phone') ? 'Swipe through them on your phone. ' : ''}First come, first served.</p></div><div class="setup foot"><ul class="who">${v.seats.map((s, i) => { const bot = s.kind === 'bot', here = mode === 'host' ? s.kind === 'screen' : i === v.you; return `<li class="${bot || done(s) ? 'done' : ''}">${badge(words, s.token)}<b>${esc(nameOf(words, s))}<small>${bot ? 'Computer' : done(s) ? 'Ready' : 'Choosing…'}</small></b>${here ? `<button data-k="pick${i}" data-pick="${i}" class="${done(s) ? '' : 'main'}">${done(s) ? 'Change' : 'Choose'}</button>` : ''}</li>`; }).join('')}</ul>
    ${v.host ? `<div class="go"><button data-k="off" ${c({ c: 'choose', on: false })}>Back</button><button data-k="go" class="big ${all ? 'main' : ''}" ${v.seats.length < 2 ? 'disabled' : ''} ${c({ c: 'start' })}>${all ? 'Start the game' : 'Start without waiting'}</button></div>` : '<p>The host starts the game.</p>'}</div>`;
}
function lobby(v: View) {
  const el = $('lobby'), typing = document.activeElement?.id === 'name' ? (document.activeElement as HTMLInputElement).value : null, had = (document.activeElement as HTMLElement)?.dataset?.k, full = v.seats.length >= 8; el.hidden = false;
  void lineup(v); if (picking >= 0) { if (v.seats[picking] && !v.game) picker.update(words, v, picking); else closePick(); if (locking >= 0 && v.seats[picking]?.token === locking) { locking = -1; const p = picking; setTimeout(() => { if (picking === p) closePick(); }, 1100); } }
  const few = v.seats.length < 2, choosing = !!v.room.choosing; el.classList.toggle('choosing', choosing);
  $('rest').innerHTML = choosing ? choice(v) : `<div class="hello"><h1>${esc(words.title)}</h1><p>${esc(words.tagline)}</p><div class="invite">${qr(invite)}<div><small>Scan to play on your phone, or go to</small><b>${esc(location.host)}</b><small>and enter</small><strong>${esc(v.code)}</strong></div></div><button data-m="copy">Copy the link for friends elsewhere</button></div>
    <div class="setup"><h2>Who is playing?</h2>${v.seats.length ? seatList(words, v, v.you, true) : '<p>Nobody is here yet. Two to eight can play.</p>'}
    ${v.host ? `<button data-k="on" class="main big" ${few ? 'disabled' : ''} ${c({ c: 'choose', on: true })}>${few ? 'Waiting for another player' : 'Choose characters'}</button>` : '<p>When everyone is here, you choose your character.</p>'}
    ${mode === 'host' && !full ? `<form class="line" data-f="me"><input id="name" maxlength="14" placeholder="Your name" aria-label="Your name" value="${esc(v.seats.some(s => s.kind === 'screen') ? '' : name)}"><button data-k="me">Play on this screen</button></form>` : ''}
    ${v.host ? `<div class="adds"><span>Add a computer player</span>${(['easy', 'steady', 'sharp'] as const).map(k => `<button data-k="${k}" ${full ? 'disabled' : ''} ${c({ c: 'addBot', skill: k })}>${cap(k)}</button>`).join('')}</div>` : ''}
    ${v.host && designs.length > 1 ? `<div class="adds"><span>Board</span>${designs.map(d => `<button data-k="d-${d}" class="${d === v.design ? 'on' : ''}" ${c({ c: 'design', id: d })}>${esc(cap(d))}</button>`).join('')}</div>` : ''}
    ${mode === 'host' && recent.length ? `<button data-k="earlier" data-m="earlier" class="quiet">${earlier ? 'Hide earlier games' : 'Pick up an earlier game'}</button>${earlier ? recent.slice(0, 3).map(g => `<button data-k="${g.id}" class="old" ${c({ c: 'reopen', id: g.id })}>${g.seats.map(s => badge(words, s.token)).join('')}<span>${esc(g.seats.map(s => s.name || words.tokens[s.token].name).join(', '))}<small>${g.status === 'finished' ? 'Finished' : 'Stopped'} in round ${g.round}</small></span></button>`).join('') : ''}` : ''}</div>`;
  // Alone on this screen, there is only one thing to do now, so the picker opens by itself.
  const here = v.seats.flatMap((s, i) => (mode === 'host' ? s.kind === 'screen' : i === v.you) ? [i] : []); if (!choosing) offered = false;
  else if (!offered && !v.game) { offered = true; if (mode !== 'watch' && here.length === 1 && (mode === 'guest' || !v.seats.some(s => s.kind === 'phone'))) openPick(here[0]); }
  if (typing !== null && $('name')) { ($('name') as HTMLInputElement).value = typing; $('name').focus(); } else if (!menuOpen && picking < 0) ([...el.querySelectorAll<HTMLElement>('[data-k]:not(:disabled)')].find(b => b.dataset.k === had) ?? el.querySelector<HTMLElement>('.main:not(:disabled)') ?? el.querySelector<HTMLElement>('.adds button'))?.focus({ preventScroll: true });
}
// ---- Who is who ----
let line: Lineup | null = null, lined = '', picking = -1, locking = -1, latest: View;
const picker = new Picker($('pick').querySelector<HTMLElement>('.picker')!, t => { locking = t; link.cmd({ c: 'token', seat: picking, token: t }); });
function openPick(seat: number) { picking = seat; $('pick').hidden = false; picker.motion = motion; picker.update(words, view!, seat); focusFirst($('pick')); }
function closePick() { picking = locking = -1; picker.stop(); $('pick').hidden = true; focusFirst(area()); }
/** Everyone who has joined, against the wall. A design without characters has no line-up. */
async function lineup(v: View) {
  if (inside) return; latest = v; if (!v.room.choosing) { if (lined) endLineup(); return; }
  if (lined !== v.design) {
    endLineup(); lined = v.design; const url = designFile(v.design, 'scene.js');
    try {
      const m = await import(url) as SceneModule; if (!m.cast || lined !== v.design) return; const [look, { Lineup }] = await Promise.all([m.cast(words), import('./three/cast.ts')]); if (lined !== v.design || line || latest.game || !latest.room.choosing) return;
      $('lobby').classList.add('lined'); line = new Lineup($('line').querySelector('canvas')!, look);
      line.on = (what, t) => { if (what === 'land') play('hit'); else if (what === 'picture') play('snap'); else { const cry = words.tokens[t].cry; if (cry) tune(cry); } };
    } catch (e) { console.error('No line-up', e); return; }
  }
  const now = latest; if (!line || now.game) return; line.motion = motion; line.update(now.seats.map(s => ({ token: s.token, name: nameOf(words, s), alias: words.tokens[s.token].alias ?? '', color: words.tokens[s.token].color, sure: !!now.room.settled?.includes(s.token) })));
}
function endLineup() { line?.stop(); line = null; lined = ''; $('lobby').classList.remove('lined'); const old = $('line').querySelector('canvas')!; old.replaceWith(old.cloneNode()); }
/** Once, where the computer asks for less motion: say what that changes and how to change it back. */
function advise() { if (!inside && less && motion === 'reduced' && !store.get('motion')) $('tip').hidden = false; }
const own = () => privateLink(view!.code, mode === 'host', mode === 'host' ? saved().key ?? '' : token);
const cap = (s: string) => s.split('-').map(w => w[0].toUpperCase() + w.slice(1)).join(' ');
const LICENCE = { CC0: 'https://creativecommons.org/publicdomain/zero/1.0/', 'CC BY 3.0': 'https://creativecommons.org/licenses/by/3.0/', 'CC BY 4.0': 'https://creativecommons.org/licenses/by/4.0/' };
function openMenu() { menuOpen = true; sheet = ''; menu(); focusFirst($('menu')); }
function closeMenu() { menuOpen = false; $('menu').hidden = true; focusFirst(area()); }
function menu() {
  const v = view, g = v?.game, over = g?.phase.k === 'over', el = $('menu'); if (!v) return; el.hidden = false;
  const last = over && g ? `<h2>${esc(say(words, 'e-over', { p: names(v)[(g.phase as { winner: number }).winner] }))}</h2>` : '<h2>Menu</h2>';
  if (sheet && !['settings', 'music', 'adults', 'game'].includes(sheet)) {
    el.innerHTML = `<div>${sheet === 'share' ? `${shareCard(pass)}<button data-m="private">Show a private link to keep</button>` : sheet === 'invite' ? linkCard('Invite friends', invite, `Friends scan this, or open the link. They are in straight away. The code is <b>${esc(v.code)}</b>.`, 'data-m="copy"') : linkCard('Your private link', own(), 'It always brings you back to your place, on any device. Keep it to yourself: whoever has it can play as you.', 'data-m="copyown"')}<button data-m="close" class="main">Done</button></div>`; return;
  }
  const seats = g && !over ? v.seats.flatMap((s, i) => (s.kind === 'bot' || g.players[i].out || !(v.host || i === v.you) ? [] : [`<button ${c({ c: 'auto', seat: i, on: !s.auto })}>${s.auto ? `Give control back to ${esc(nameOf(words, s))}` : `Let the computer play for ${esc(nameOf(words, s))}`}</button><button class="warn" data-twice="${esc(say(words, 'h-quit', { p: nameOf(words, s) }))}" ${c({ c: 'surrender', seat: i })}>Surrender for ${esc(nameOf(words, s))}</button>`])).join('') : '', plays = mode !== 'watch';
  // One short list. What is needed less often is one step further.
  const back = '<div class="two"><button data-m="back">Back</button><button data-m="close" class="main">Done</button></div>', host = g && !over && v.host;
  if (sheet === 'settings') {
    const row = (m: string, name: string, now: string, more = '') => `<button data-m="${m}" ${more} class="set"><span>${name}</span><b>${now}</b></button>`;
    const part: Record<Part, string> = { music: 'Music', effects: 'Sound effects', voices: 'Commentators' };
    el.innerHTML = `<div><h2>Settings</h2>${row('mute', 'Sound', sound.on ? 'On' : 'Off')}${PARTS.filter(sound.has).map(p => row('vol', part[p], cap(sound.level(p)), `data-p="${p}" ${sound.on ? '' : 'disabled'}`) + (p === 'music' && sound.songs.length > 1 ? row('music', 'Song', sound.song?.name ?? 'All in turn') : p === 'voices' && sound.level(p) !== 'off' && chooser?.canSwear ? row('adults', 'Adults only', sound.adults ? 'On' : 'Off') : '')).join('')}${hasSolid ? row('look', 'View', flat ? '2D' : '3D') : ''}${row('motion', 'Animations', cap(motion))}${row('full', 'Full screen', document.fullscreenElement ? 'On' : 'Off')}${v.host ? `<h3>For everyone</h3>${row('pace', 'Pace', cap(v.room.pace ?? 'relaxed'))}${row('trades', 'Agreed trades', v.room.trades === 'side' ? 'At the side' : 'Pause to show')}` : ''}${back}</div>`; return;
  }
  if (sheet === 'music') {
    const now = sound.song, one = (name: string, label: string, about: string, on: boolean) => `<button data-m="song" data-song="${esc(name)}" aria-pressed="${on}" class="set"><span>${esc(label)}</span><small>${esc(about)}</small></button>`, away = (to: string, text: string) => `<a href="${esc(to)}" target="_blank" rel="noopener">${esc(text)}</a>`;
    el.innerHTML = `<div><h2>Song</h2>${one('', 'All in turn', 'One after another', !now)}${sound.songs.map(s => one(s.name, s.name, s.about, s === now)).join('')}${back}<h3>Credits</h3><small class="credits">${sound.songs.map(s => `${away(s.from, s.name)} by ${esc(s.by)}, ${away(LICENCE[s.licence], s.licence)}`).join('<br>')}<br>Some are shortened, and their loudness is evened out.</small></div>`; return;
  }
  if (sheet === 'adults') { el.innerHTML = '<div><h2>Adults only</h2><p>The commentators will swear and make sexual jokes, out loud, on this screen. Turn it on only when everyone in the room is an adult.</p><button data-m="swear" class="warn">Turn it on</button><button data-m="back" class="main">Keep it clean</button></div>'; return; }
  if (sheet === 'game') { el.innerHTML = `<div><h2>Players and game</h2>${seats}${host ? '<h3>For everyone</h3><button data-m="restart">Restart with the same players</button><button class="warn" data-m="end">Stop this game</button><small>A stopped game can be picked up again for a day.</small>' : ''}${back}</div>`; return; }
  el.innerHTML = `<div>${last}${over && v.host ? `<button class="main" ${c({ c: 'restart' })}>Play again</button><button ${c({ c: 'lobby' })}>Change players</button>` : ''}<button data-m="close" class="${over && v.host ? '' : 'main'}">${over ? 'Look at the board' : g ? 'Keep playing' : 'Close'}</button>${host && mode === 'host' && !v.room.paused ? `<button ${c({ c: 'pause' })}>Pause the game</button>` : ''}<button data-m="invite">Invite friends</button>${plays ? '<button data-m="share">Use another device too</button>' : ''}<button data-m="settings">Settings</button>${seats || host ? '<button data-m="game">Players and game</button>' : ''}<button data-m="leave">Go to the start page</button><p>Table <b>${esc(v.code)}</b>, version ${VERSION}</p></div>`;
}
// ---- Before there is a table ----
const hello = () => `<div class="hello"><h1>${esc(words.title)}</h1><p>${esc(words.tagline)}</p></div>`;
/** Start a game, join one, or go back to one. */
async function start(error = '') {
  await design('classic'); view = null; fit(); const el = $('lobby'), games = await myGames().catch(() => []); el.hidden = false; $('menubtn').hidden = true;
  if (lined) endLineup(); $('rest').innerHTML = `${hello()}<div class="setup"><h2>Play</h2><button class="main big" data-m="host">Start a new game</button>${gameList(words, games.slice(0, 4))}<hr><h3>Join a game</h3><form class="line" data-f="code"><input id="code" class="code" maxlength="7" autocomplete="off" spellcheck="false" placeholder="Code" aria-label="Code"><button>Join</button></form><p>Enter the four letters from your friend. To carry on a game from another device, enter its six numbers.</p></div>`;
  if (error) note(error); focusFirst(el);
}
/** Someone followed a link on a computer. Ask who they are. */
async function ask(error = '') {
  if (inside) return; await design('classic'); view = null; fit(); const el = $('lobby'); el.hidden = false; $('menubtn').hidden = true; $('players').hidden = $('side').hidden = true;
  if (lined) endLineup(); $('rest').innerHTML = `${hello()}<div class="setup"><h2>Join table ${esc(table)}</h2><form class="line" data-f="join"><input id="name" maxlength="14" autocomplete="nickname" placeholder="Your name" aria-label="Your name" value="${esc(name)}"><button class="main">Take a seat</button></form><p>You see the board here, and play only for yourself.</p><hr><button data-m="watch">Only watch</button><button data-m="home">Go to the start page</button></div>`;
  $('name').focus(); if (error) note(error);
}
function open(m: typeof mode) { mode = m; lead(m === 'host'); playMusic(!inside); link.open(); }
document.addEventListener('submit', e => {
  e.preventDefault(); wake(); const f = e.target as HTMLFormElement, value = f.querySelector('input')!.value.trim();
  if (f.dataset.f === 'me') { store.set('name', name = value); f.querySelector('input')!.blur(); link.cmd({ c: 'addSeat', name: value || `Player ${view!.seats.length + 1}`, pad: -1 }); }
  else if (f.dataset.f === 'join') { if (!value) { $('name').focus(); return; } name = value; open('guest'); }
  else { const x = value.replace(/\s/g, '').toUpperCase(); if (/^\d{6}$/.test(x)) void redeem(x, false).then(r => ('to' in r ? go(r.to) : note(words.errors[r.error]))); else if (/^[A-Z]{4}$/.test(x)) location.href = `/play/${x}`; else note(words.errors['no-table']); }
});
/** Opens a page, also when it is the one we are on. */
function go(to: string) { if (to === location.pathname + location.search) location.reload(); else location.href = to; }
document.addEventListener('click', e => {
  wake(); const b = (e.target as Element).closest<HTMLElement>('[data-c],[data-m],[data-admit],[data-refuse],[data-go],[data-pick],#menubtn,#skip'); if (!b) return;
  if (b.dataset.pick) { openPick(Number(b.dataset.pick)); return; }
  if (b.id === 'skip') { skip(true); return; }
  if (b.dataset.admit || b.dataset.refuse) { link.send(answer(b)); return; }
  if (b.dataset.go) { const code = b.dataset.code!; if (b.dataset.go === 'seat') go(`/play/${code}`); else { store.set('table', JSON.stringify({ code, key: store.get(`host-${code}`) })); open('host'); } return; }
  if (b.id === 'menubtn') { menuOpen ? closeMenu() : openMenu(); return; }
  if (b.dataset.twice && !b.dataset.sure) { b.dataset.sure = '1'; b.textContent = b.dataset.twice; return; }
  if (b.dataset.c) { if (menuOpen) closeMenu(); link.cmd(JSON.parse(b.dataset.c)); return; }
  const m = b.dataset.m, twice = (text: string, then: () => void) => { if (b.dataset.sure) { closeMenu(); then(); } else { b.dataset.sure = '1'; b.textContent = text; } };
  if (m === 'picked') closePick(); else if (m === 'close') closeMenu(); else if (m === 'mute' || m === 'vol') {
    const p = b.dataset.p as Part; if (m === 'mute') sound.on = !sound.on; else sound.next(p); if (p === 'effects') play('card');
    menu(); $('menu').querySelector<HTMLElement>(p ? `[data-p=${p}]` : '[data-m=mute]')?.focus();
  }
  else if (m === 'look' || m === 'motion' || m === 'pace' || m === 'trades') {
    if (m === 'look') { flat = !flat; store.set('look', flat ? '2d' : ''); void redraw(); }
    else if (m === 'motion') { setMotion(MOTIONS[(MOTIONS.indexOf(motion) + 1) % 3]); store.set('motion', motion); $('tip').hidden = true; board?.rest(); }
    // The host's choice, for every screen. It shows here at once, and comes back from the server with the next update.
    else if (view) { const r = view.room, set = m === 'pace' ? { pace: PACES[(PACES.indexOf(r.pace ?? 'relaxed') + 1) % 3] } : { trades: r.trades === 'side' ? 'stop' as const : 'side' as const }; view.room = { ...r, ...set }; link.cmd({ c: 'set', ...set }); }
    menu(); $('menu').querySelector<HTMLElement>(`[data-m=${m}]`)?.focus();
  }
  else if (m === 'tipfull') { setMotion('full'); store.set('motion', 'full'); $('tip').hidden = true; } else if (m === 'tipok') { store.set('motion', motion); $('tip').hidden = true; }
  else if (m === 'full') { (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.())?.catch(() => note('Full screen is not available here')); closeMenu(); }
  else if (m === 'end') twice('Press again to stop the game for everyone', () => link.cmd({ c: 'lobby' })); else if (m === 'restart') twice('Press again to start over', () => link.cmd({ c: 'restart' })); 
  else if (m === 'copy') navigator.clipboard.writeText(invite).then(() => note('Link copied. Send it to your friends'), () => note(invite, true));
  else if (m === 'share') link.send({ m: 'share', secret: mode === 'host' ? saved().key ?? '' : token, name });
  else if (m === 'leave') { store.set('table', ''); go('/'); }
  else if (m === 'song') { sound.choose(b.dataset.song || null); menu(); $('menu').querySelector<HTMLElement>('[aria-pressed=true]')?.focus(); }
  else if (m === 'back') { sheet = sheet === 'music' || sheet === 'adults' ? 'settings' : ''; menu(); focusFirst($('menu')); }
  else if (m === 'adults' && sound.adults || m === 'swear') { sound.adults = m === 'swear'; sheet = 'settings'; menu(); $('menu').querySelector<HTMLElement>('[data-m=adults]')?.focus(); }
  else if (m === 'private' || m === 'invite' || m === 'settings' || m === 'music' || m === 'adults' || m === 'game') { sheet = m; menu(); focusFirst($('menu')); }
  else if (m === 'copyown') navigator.clipboard.writeText(own()).then(() => note('Private link copied'), () => note('Copying is not possible in this browser'));
  else if (m === 'earlier') { earlier = !earlier; lobby(view!); } else if (m === 'home') go('/'); else if (m === 'host') { store.set('table', ''); open('host'); } else if (m === 'watch') open('watch');
});

// ---- Controllers, remotes and keys ----
const area = () => (menuOpen ? $('menu') : picking >= 0 ? $('pick') : !$('knocks').hidden && !(view?.game && !view.room.paused) ? $('knocks') : !$('room').hidden ? $('room') : view?.game ? $($('away').hidden ? 'local' : 'away') : $('lobby'));
/** In a game, a controller that belongs to one player may only act on that player's turn. */
function allowed(pad: number) { if (menuOpen || !view?.game || pad < 0 || mode !== 'host') return true; const owner = view.seats[mine(view)]?.pad ?? -1; return owner === pad || (owner < 0 && !view.seats.some(s => s.pad === pad)); }
const sticks = new Map<number, Stick>();
listen({
  dir: (d, pad) => { if (allowed(pad)) moveFocus(area(), d); },
  press: pad => {
    wake(); if (mode === 'host' && view && !view.game && !menuOpen && picking < 0 && pad >= 0 && !view.seats.some(s => s.pad === pad)) { link.cmd({ c: 'addSeat', name: `Player ${view.seats.length + 1}`, pad }); return; }
    // While something is being shown, pressing skips it. Not straight away, so that a double press on a button does not.
    if (busy && view?.game && !menuOpen && $('room').hidden && $('knocks').hidden) { if (Date.now() - since > 700 && !skipping) skip(true); return; }
    if (!allowed(pad)) return; const a = document.activeElement as HTMLElement; if (area().contains(a)) a.click(); else focusFirst(area());
  },
  back: pad => { if (menuOpen) closeMenu(); else if (picking >= 0) closePick(); else if (view && (!allowed(pad) || $('local').hidden || !local.back())) openMenu(); },
  menu: () => (menuOpen ? closeMenu() : view && openMenu()),
  stick: (x, y, pad) => { let s = sticks.get(pad); if (!s) sticks.set(pad, s = new Stick()); s.read(x, y, performance.now(), local.hand, () => !busy && !menuOpen && local.rolls && !local.hand.holding && allowed(pad)); },
});

// Out of sight on a phone: let go of the line, so that nobody waits for this board, and pick the game up again when it is looked at.
if (inside) {
  addEventListener('look', () => { asleep = !!self.frameElement?.parentElement?.hidden; if (asleep) { link.stop(); queue.length = 0; board?.jump(true); } else { board?.jump(false); fit(); link.open(); } });
  $('info').addEventListener('click', () => look(null));
}

const saved = () => { try { return JSON.parse(store.get('table') || '{}') as { code?: string; key?: string }; } catch { return {}; } };
let watching = '';
/** Our seat is gone, so back to the page for joining. */
function out(why: string) { link.stop(); if (token) store.set(`seat-${table}`, ''); if (store.get('code') === table) store.set('code', ''); token = ''; void ask(why); }
const link = new Link(() => (mode === 'host' ? { m: 'host', ...saved() } : mode === 'watch' ? { m: 'watch', code: table } : { m: 'join', code: table, name, token, rejoin: !!token, board: true }), (m: ToClient) => {
  if (m.m === 'hosted') { upToDate(m.version); invite = m.url; if (m.code !== view?.code) { view = null; cash = []; } store.set('table', JSON.stringify({ code: m.code, key: m.key })); store.set(`host-${m.code}`, m.key); }
  else if (m.m === 'joined') { upToDate(m.version); note(''); table = m.code; token = m.token; invite = `${location.origin}/join/${m.code}`; if (token) { store.set(`seat-${m.code}`, token); store.set('code', m.code); store.set('name', name); } }
  else if (m.m === 'knocking') note('Waiting for the host to let you in…', true);
  else if (m.m === 'gone') out(words.errors[m.code]);
  else if (m.m === 'view' && mode === 'guest' && token && m.v.you < 0) out('You are no longer at this table');
  else if (m.m === 'shared') { pass = m.pass; sheet = 'share'; menu(); focusFirst($('menu')); }
  else if (m.m === 'view') { if (m.v.moves !== view?.moves) stir(); knocks = m.knocks; $('knocks').innerHTML = knockList(words, m.v, knocks); { const fresh = $('knocks').hidden && knocks.length; $('knocks').hidden = !knocks.length; if (fresh) { play('bid'); if (!menuOpen && !(m.v.game && !m.v.room.paused) && document.activeElement?.tagName !== 'INPUT') focusFirst($('knocks')); } } const kind = `${m.v.code}${m.v.status}`; if (!m.v.game && kind !== watching) link.send({ m: 'recent' }); watching = kind; queue.push(m.v); void pump(); }
  else if (m.m === 'hold') shake(m.n, m.x, m.y);
  else if (m.m === 'recent') { recent = m.games; if (view && !view.game) lobby(view); }
  else if (m.m === 'error' && words) { if (mode !== 'host' && !view) { link.stop(); void ask(words.errors[m.code]); return; } note(words.errors[m.code]); local.free(); }
}, up => note(up ? '' : 'Reconnecting…', !up));
fit();
// A phone that opens the plain address wants its seat, not a second big screen. The join page links back here.
const [, page, wanted] = location.pathname.split('/');
document.body.classList.toggle('inside', inside);
if (page !== 'play' && isPhone() && !location.search.includes('screen')) location.replace('/join');
else if (page === 'play' && !inside && isPhone() && store.get(`seat-${wanted}`)) location.replace(`/join/${wanted}`);
else void fetch('/designs.json').then(r => r.json()).then(async d => {
  designs = d; await design('classic');
  if (page === 'play') { table = decodeURIComponent(wanted ?? '').toUpperCase().slice(0, 4); token = store.get(`seat-${table}`); if (token) open('guest'); else await ask(); }
  else if (saved().key) { store.set(`host-${saved().code}`, saved().key!); open('host'); } else await start();
}).catch(gone);
// For automatic checks of the picture.
Object.assign(window, { game: { state: () => view, info: () => board?.info(), idle: () => !busy && !queue.length, board: () => board } });
