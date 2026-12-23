// A sample of the solid table that runs by itself in one page: the real rules, the real computer players and the real words, with no server.
import { BOARD } from '../src/engine/board.ts';
import { actor } from '../src/engine/engine.ts';
import type { Event, Side } from '../src/engine/types.ts';
import { Table, type View } from '../src/table/table.ts';
import { Panel, deedCard } from '../src/client/panel.ts';
import { badge, chip, describe, esc, nameOf, say } from '../src/client/say.ts';
import { clack, play, sound, useSounds, wake } from '../src/client/sound.ts';
import { physics } from '../src/client/three/toss.ts';
import { Table3D } from '../src/client/three/table3d.ts';
import words from '../src/designs/classic/words.ts';
import { solid } from '../src/designs/classic/solid.ts';
import { GROUPS, groupSpaces } from '../src/engine/board.ts';
import { deedsOf, ownsGroup, worth } from '../src/engine/engine.ts';
import { opening } from './start.ts';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T, ME = 0, money = words.money;
let view: View | null = null, board: Table3D, table: Table, busy = false, cash: number[] = [], looking: number | null = null, pace = 1, n = 0, skipping = false, demo = false, game = 0;
const queue: View[] = [], names = (v: View) => v.seats.map(s => nameOf(words, s));
useSounds(words);

function deal() {
  const mine = ++game, s = opening(), seat = (name: string, kind: 'screen' | 'bot', token: number) => ({ name, kind, skill: 'sharp' as const, key: '', token, auto: false, pad: -1 });
  void table?.close(); queue.length = 0; view = null; $('feed').innerHTML = '';
  const record = { ...Table.blank('sample', 'DEMO', 'classic', '', [seat('You', 'screen', 0), seat('', 'bot', 3), seat('', 'bot', 5), seat('', 'bot', 2)]), status: 'playing' as const, seed: 1, start: s, state: s };
  const t: Table = new Table(record, { save: async () => {}, find: async () => null, shown: () => {}, designs: ['classic'], seed: () => 1, id: () => `a${++n}`, changed: e => { if (mine === game) { queue.push(t.view(e, -1, true)); void pump(mine); } } }, [], { think: 900, cap: 240000 });
  table = t; board.players(record.seats.map(x => ({ token: x.token, name: nameOf(words, { ...x, online: true, board: false }), color: words.tokens[x.token].color, ink: words.tokens[x.token].ink }))); t.screen(1, true);
}
function fit() {
  const w = innerWidth, h = innerHeight, narrow = w < h * 1.15, rem = Math.max(narrow ? 11 : 9.5, Math.min(w / (narrow ? 50 : 128), h / 67.5)); document.documentElement.style.fontSize = rem + 'px'; document.body.classList.toggle('narrow', narrow);
  board?.resize(w, h, narrow ? { x: 0, y: rem * 7, w, h: h * 0.46 } : { x: rem * 20.5, y: rem * 0.5, w: w - rem * 47.5, h: h - rem * 6 });
}
const headline = (t: string) => { $('say').textContent = t; };
const feed = (t: string) => { const li = document.createElement('li'); li.textContent = t; $('feed').prepend(li); while ($('feed').children.length > 30) $('feed').lastChild!.remove(); };
function count(p: number, change: number) { if (p < 0) return; cash[p] += change; const el = $('players').children[p]; if (!el) return; el.querySelector('strong')!.textContent = money(cash[p]); const f = document.createElement('em'); f.className = change < 0 ? 'less' : 'more'; f.textContent = (change < 0 ? '−' : '+') + money(Math.abs(change)); el.append(f); setTimeout(() => f.remove(), 1600); }
const mark = (p: number) => [...$('players').children].forEach((el, i) => el.classList.toggle('now', i === p));
async function pay(from: number, to: number, amount: number) { count(from, -amount); if (from >= 0) play('pay'); await board.pay(from, to, amount, money(amount)); count(to, amount); if (to >= 0) play('gain'); }
async function readCard(deck: number, text: string) { const d = words.decks[deck], el = $('card'); el.innerHTML = `<div style="--c:${d.color}"><h3>${esc(d.name)}</h3><p>${esc(text)}</p></div>`; el.hidden = false; play('card'); await board.run(2200 + text.length * 42); el.hidden = true; }

/** The computers have opinions. At most one remark a turn, only about things that matter to them, and the game never waits for it. */
const LINES = {
  gloat: ['Pleasure doing business.', 'Do wipe your feet on the way out.', 'I accept cash, cash, or cash.'], ouch: ['That was my holiday money.', 'My accountant will hear about this.', 'Daylight robbery. I respect it.'],
  buy: ['Needs work. So do I.', 'It has potential. Mostly for me.', 'I never even looked inside.'], build: ['Planning permission? What planning permission?', 'That wall is meant to lean.'], jail: ['I was framed.', 'My lawyer is also in here.'],
};
let said = false, lines = 0, built = 0;
function remark(p: number, k: keyof typeof LINES) { if (said || p <= ME || skipping || !view || view.seats[p].kind !== 'bot') return; said = true; board.speak(p, LINES[k][lines++ % LINES[k].length]); }

async function showEvent(e: Event, v: View, before: View | null) {
  const s = v.game!, text = describe(words, e, names(v), s); if (e.e === 'turn') { skip(false); said = false; built = 0; }
  if (e.e !== 'card') headline(text); if (!['turn', 'dice', 'bid', 'pass', 'between'].includes(e.e)) feed(text);
  switch (e.e) {
    case 'turn': mark(e.p); play('turn'); void board.focus(e.p); await board.run(1300); return;
    case 'dice': await board.roll(e.p, e.dice); return;
    case 'move': if (e.how === 'jail') { play('jail'); remark(e.p, 'jail'); } await board.move(e.p, e.to, e.how, () => { if (!skipping) play('step'); }); return;
    case 'card': await board.draw(e.deck, () => readCard(e.deck, text)); return;
    case 'pay': { const hurts = e.amount >= 50; await pay(e.from, e.to, e.amount); if (hurts && e.why === 'rent') remark(e.to, 'gloat'); if (hurts) remark(e.from, 'ouch'); return; }
    case 'deed': $('info').innerHTML = ''; board.highlight(null); await pay(e.p, -1, e.price); await board.give(e.space, e.p); remark(e.p, 'buy'); return;
    case 'won': await pay(e.p, -1, e.price); return;
    case 'build': { const cost = (before?.game?.players[e.p].cash ?? 0) - s.players[e.p].cash; if (cost > 0) count(e.p, -cost); play('build'); if (!built) remark(e.p, 'build'); await board.build(s, e.space, built++ > 0); await board.run(150); return; }
    case 'traded': { const ph = before?.game?.phase; if (ph?.k === 'trade') await showTrade(v, ph.from, ph.to, ph.give, ph.get); return; }
    case 'bid': case 'pass': play('bid'); await board.run(700); return;
    case 'over': play('win'); await board.run(1500); return;
    default: await board.run(1300);
  }
}
/** The trade spotlight: who, what each gives, and then it changes hands. */
async function showTrade(v: View, a: number, b: number, give: Side, get: Side) {
  const who = names(v), one = (i: number, x: Side) => `<div><h3>${badge(words, v.seats[i].token)}${esc(who[i])}</h3><small>gives</small><ul>${[...x.deeds.map(k => `${chip(words, k)}${esc(words.spaces[k])}`), ...(x.cash ? [money(x.cash)] : []), ...(x.passes ? [`${x.passes} × ${esc(say(words, 'pass-card'))}`] : [])].map(t => `<li>${t}</li>`).join('')}</ul></div>`, el = $('trade');
  const flip = board.sideOf(a) > board.sideOf(b); el.innerHTML = `<h2>Trade agreed</h2>${flip ? one(b, get) + one(a, give) : one(a, give) + one(b, get)}`; el.hidden = skipping; play('card'); await board.trade(a, b, give, get, money); el.hidden = true;
}
async function pump(id: number) {
  if (busy) return; busy = true;
  while (queue.length) {
    const v = queue.shift()!, before = view, t = table;
    try { if (!view) { board.sync(v.game, -1); cash = v.game!.players.map(p => p.cash); drawPlayers(v); } if (v.events.length) { $('local').hidden = true; $('skip').removeAttribute('disabled'); for (const e of v.events) { if (id !== game) break; await showEvent(e, v, before); } } if (t === table) { view = v; if (!queue.length || v.events.length) render(v); t.showed(1, v.seq); } } catch (e) { console.error(e); if (t === table) t.showed(1, v.seq); }
  }
  busy = false; if (id !== game && queue.length) void pump(game);
}
function drawPlayers(v: View) {
  const s = v.game!, now = actor(s);
  $('players').innerHTML = s.players.map((p, i) => { const seat = v.seats[i], sets = GROUPS.map((_, g) => { const c = groupSpaces(g).filter(j => s.deeds[j].owner === i).length; return c ? `<i class="${ownsGroup(s, i, g) ? 'full' : ''}" style="background:${words.groups[g].color}">${c}</i>` : ''; }).join('') + (['station', 'utility'] as const).map(k => { const c = deedsOf(s, i).filter(j => BOARD[j].kind === k).length; return c ? `<i style="background:${k === 'station' ? words.kinds.stationColor : words.kinds.utilityColor}">${c}</i>` : ''; }).join('');
    return `<div class="${i === now ? 'now' : ''} ${p.out ? 'out' : ''}">${badge(words, seat.token)}<b>${esc(nameOf(words, seat))}</b><strong>${money(p.cash)}</strong><small>${esc(p.out ? say(words, 's-out') : p.jail ? say(words, 's-jail') : `Worth ${money(worth(s, i))}`)}</small><span>${sets}</span></div>`; }).join('');
}
function info(v: View) { const s = v.game!, ph = s.phase, space = looking ?? (ph.k === 'buy' ? ph.space : null), show = space !== null && ($('local').hidden || looking !== null); $('info').innerHTML = show ? deedCard(words, space, s, names(v)) : ''; board.highlight(space); }
const local = new Panel($('local'), words, a => { skip(false); void table.command({ c: 'act', seat: ME, a, moves: view!.moves }, null, `m${++n}`).catch(() => local.free()); });
function render(v: View) {
  const s = v.game!, now = actor(s), my = now === ME || s.phase.k !== 'roll'; cash = s.players.map(p => p.cash); drawPlayers(v); board.sync(s, now); if (now === ME) { skip(false); void board.focus(now); }
  $('local').hidden = !(now === ME) || !my; if (now === ME) { local.update(v, ME); $('local').querySelector<HTMLElement>('button.main:not(:disabled)')?.focus({ preventScroll: true }); } looking = null; info(v);
  headline(s.phase.k === 'over' ? say(words, 'e-over', { p: names(v)[s.phase.winner] }) : `${names(v)[now]}${now === ME ? ', your move' : ' is thinking'}`); if (now === ME) headline('Your move'); $('skip').toggleAttribute('disabled', now === ME && !queue.length);
}
function skip(on: boolean) { skipping = on; board.jump(on); $('skip').classList.toggle('on', on); $('skip').textContent = on ? 'Skipping this turn' : 'Skip'; if (on) $('trade').hidden = true; }
/** Shows what an agreed trade looks like, without changing the game. */
async function demoTrade() {
  if (busy || demo || !view || actor(view.game!) !== ME) return; demo = busy = true; $('skip').removeAttribute('disabled'); $('local').hidden = true; const s = view.game!, mine = deedsOf(s, 0).filter(i => !s.deeds[i].level), theirs = deedsOf(s, 2).filter(i => !s.deeds[i].level), give = { deeds: mine.slice(-1), cash: 120, passes: 0 }, get = { deeds: theirs.slice(-2), cash: 0, passes: 0 };
  headline(say(words, 'e-traded', { p: names(view)[0], q: names(view)[2] })); await showTrade(view, 0, 2, give, get); await board.run(1200); demo = busy = false; render(view); if (queue.length) void pump(game);
}
document.addEventListener('click', e => {
  wake(); const b = (e.target as Element).closest<HTMLElement>('#bar button'); if (!b) return;
  if (b.id === 'skip') skip(true); else if (b.id === 'tradebtn') void demoTrade(); else if (b.id === 'view') board.reset(); else if (b.id === 'again') { skip(true); setTimeout(() => { skip(false); deal(); }, 60); } else if (b.id === 'snd') { sound.on = !sound.on; b.textContent = `Sound ${sound.on ? 'on' : 'off'}`; }
  else if (b.id === 'motion') { const all = ['full', 'reduced', 'off'] as const; setMotion(all[(all.indexOf(board.motion) + 1) % 3]); }
  else if (b.dataset.pace) { board.speed = pace = +b.dataset.pace; for (const x of document.querySelectorAll('[data-pace]')) x.classList.toggle('on', x === b); }
});
document.addEventListener('keydown', e => { if (e.code === 'Space' && busy && !(e.target as Element).closest('#local')) { e.preventDefault(); skip(true); } });
function setMotion(m: Table3D['motion']) { board.motion = m; $('motion').textContent = `Animations: ${m}`; board.rest(); if (view) void board.focus(actor(view.game!)); try { localStorage.setItem('di-motion', m); } catch { /* private mode */ } }
addEventListener('resize', fit);
void (async () => {
  board = new Table3D($<HTMLCanvasElement>('board') as unknown as HTMLCanvasElement, $('tags'), await solid(words), { shake: () => clack(0.25), hit: f => clack(f), note: () => clack(0.12, 2600), land: () => clack(0.15, 1400) });
  board.onpick = i => { if (!view || busy) return; looking = i !== null && 'price' in BOARD[i] && i !== looking ? i : null; info(view); };
  try { const m = localStorage.getItem('di-motion'); if (m === 'reduced' || m === 'off') setMotion(m); } catch { /* private mode */ }
  fit(); await board.start(); fit(); board.rest(true); deal(); $('load').hidden = true;
  // Say so if the dice physics cannot start here, since the throw would silently be skipped.
  physics().then(() => { $('bar').dataset.dice = 'ready'; }, e => { console.error(e); feed('The dice cannot be thrown in this browser, so they are only placed.'); });
})().catch(e => { console.error(e); $('load').textContent = 'This browser cannot show 3D. Try a current Chrome, Edge, Safari or Firefox.'; });
Object.assign(window, { sample: { board: () => board, view: () => view, busy: () => busy, state: () => $('say').textContent } });
