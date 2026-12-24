// One player's controls. A phone shows this full screen, and the big screen shows it for players who share it.
import { BOARD, GROUPS, HOTEL, JAIL_FEE, STATION_RENT, UTILITY_MULT, groupSpaces, priceOf } from '../engine/board.ts';
import { actor, bidding, check, deedsOf, groupOf, houseCost, interest, minBid, mortgageValue, options, ownsGroup, rent, unmortgageCost } from '../engine/engine.ts';
import type { Action, Side, State } from '../engine/types.ts';
import { FLIPS, type View } from '../table/table.ts';
import type { Words } from './contract.ts';
import { badge, chip, colorOf, esc, nameOf, say } from './say.ts';
import { Hand, cup } from './throw.ts';

type Tab = 'play' | 'deeds' | 'trade' | 'board';
const blank = (): Side => ({ cash: 0, deeds: [], passes: 0 });

export function deedCard(w: Words, i: number, s: State | null, names: string[]): string {
  const b = BOARD[i], d = s?.deeds[i], m = w.money, rows: [string, string, boolean][] = [];
  if (!('price' in b)) return '';
  const own = d && d.owner >= 0 && !d.mortgaged ? d : null;
  if (b.kind === 'street') {
    const set = !!own && ownsGroup(s!, own.owner, b.group);
    rows.push([say(w, 'd-rent'), m(b.rent[0]), !!own && !own.level && !set], [say(w, 'd-set'), m(b.rent[0] * 2), !!own && !own.level && set]);
    for (let l = 1; l < HOTEL; l++) rows.push([l === 1 ? `1 ${say(w, 'house')}` : say(w, 'd-houses', { n: l }), m(b.rent[l]), own?.level === l]);
    rows.push([say(w, 'd-hotel'), m(b.rent[HOTEL]), own?.level === HOTEL], [say(w, 'd-build'), m(houseCost(i)), false]);
  } else {
    const n = own ? deedsOf(s!, own.owner).filter(j => BOARD[j].kind === b.kind).length : 0;
    if (b.kind === 'station') for (let k = 1; k <= 4; k++) rows.push([k === 1 ? say(w, 'd-rent') : say(w, 'd-station', { n: k }), m(STATION_RENT[k]), n === k]);
    else for (let k = 1; k <= 2; k++) rows.push([k === 1 ? say(w, 'd-rent') : say(w, 'd-utility-n', { n: k }), say(w, 'd-utility', { n: UTILITY_MULT[k] }), n === k]);
  }
  rows.push([say(w, 'd-mortgage'), m(mortgageValue(i)), false]);
  const who = !d || d.owner < 0 ? `${say(w, 'd-unowned')}, ${m(b.price)}` : say(w, 'd-owner', { p: names[d.owner] }) + (d.mortgaged ? `. ${say(w, 'mortgaged')}` : '');
  return `<div class="deed"><h3 style="--c:${colorOf(w, i)}">${esc(w.spaces[i])}</h3><p>${esc(who)}</p><dl>${rows.map(([k, v, on]) => `<div class="${on ? 'on' : ''}"><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl></div>`;
}
/** Who is still in the auction, and who has left it. */
export function bidders(w: Words, s: State, tokens: number[], names: string[], me: number): string {
  const ph = s.phase; if (ph.k !== 'auction') return '';
  return `<h3>${esc(say(w, 'q-title'))}</h3><ul class="bidders">${s.players.flatMap((p, i) => (p.out ? [] : [`<li class="q-${bidding(s, i)}">${badge(w, tokens[i])}<b>${esc(names[i])}${i === me ? ' (you)' : ''}</b><small>${esc(bidState(w, s, i))}</small></li>`])).join('')}</ul>`;
}
export const bidState = (w: Words, s: State, i: number) => say(w, `q-${bidding(s, i)!}`, { n: s.phase.k === 'auction' ? w.money(s.phase.bid) : '' });
const pips = (w: Words, l: number) => (l === HOTEL ? '<i class="pip hotel"></i>' : '<i class="pip"></i>'.repeat(l));

export class Panel {
  w: Words;
  private root: HTMLElement; private act: (a: Action) => void; private handlers = new Map<string, () => void>();
  private tab: Tab = 'play'; private to = -1; private give = blank(); private get = blank(); private sure = false; private leaving = false; private bid = 0; private open = -1;
  private view: View | null = null; private seat = -1; private key = ''; private names: string[] = []; private timer = 0; private extra = '';
  /** Holds the dice when it is time to roll. */ hand: Hand;
  /** On a phone the board is one more tab. This hears whether it is the open one. */ onboard: ((on: boolean) => void) | null = null; /** Goes in the top line. */ head = '';
  /** Throws the board over, in looks that can. */ onflip: ((seat: number) => void) | null = null;
  /** `hold` hears how hard the dice are being shaken, or -1 when they are put back. */
  constructor(root: HTMLElement, w: Words, act: (a: Action) => void, hold: (n: number, x: number, y: number) => void) {
    this.root = root; this.w = w;
    // One press, one action: ignore more presses until the table answers.
    this.act = a => { if (root.classList.contains('busy')) return; root.classList.add('busy'); clearTimeout(this.timer); this.timer = window.setTimeout(() => this.free(), 5000); act(a); };
    this.hand = new Hand(root, () => this.rolls, { hold, drop: () => { hold(-1, 0, 0); this.draw(); }, toss: how => this.act({ t: 'roll', how }) });
    root.addEventListener('click', e => { const b = (e.target as Element).closest<HTMLButtonElement>('button[data-id]'); if (b && !b.disabled) this.handlers.get(b.dataset.id!)?.(); });
  }
  /** Opens the controls again. */
  home() { if (this.tab === 'board') { this.tab = 'play'; this.draw(); } }
  free() { this.root.classList.remove('busy'); this.hand.rest(); }
  /** This player may throw now. */
  get rolls() { const v = this.view; return !!v?.game && !v.room.paused && !this.root.hidden && !this.root.classList.contains('busy') && check(v.game, this.seat, { t: 'roll' }) === null; }
  /** Controller "back": leave a tab, or report that there was nothing to leave. */
  back(): boolean { if (this.tab === 'play') return false; this.tab = 'play'; this.draw(); return true; }
  update(view: View, seat: number, extra = '') {
    this.view = view; this.seat = seat; this.extra = extra; this.names = view.seats.map(s => nameOf(this.w, s)); this.free();
    const s = view.game!, ph = s.phase, key = `${seat}:${actor(s)}:${ph.k}:${'space' in ph ? ph.space : ''}`;
    // Building and trading go on across several presses, so those tabs stay open while it is still your move.
    if (key !== this.key) { const same = this.key.split(':').slice(0, 2).join() === key.split(':').slice(0, 2).join() && ['roll', 'manage', 'between', 'debt'].includes(ph.k); this.key = key; if (this.tab !== 'board' && (!same || ph.k === 'debt')) this.tab = 'play'; this.sure = this.leaving = false; this.give = blank(); this.get = blank(); this.root.querySelector('.body')?.scrollTo(0, 0); }
    if (ph.k === 'auction') this.bid = Math.max(this.bid, minBid(ph.bid)); else this.bid = 0;
    // The cup stays the same thing while it is held, because a finger that loses what it touched can lose the dice.
    if (this.hand.holding && this.rolls) return; this.hand.cancel(); this.draw();
  }
  private get tokens() { return this.view!.seats.map(s => s.token); }
  private btn(id: string, label: string, fn: () => void, cls = '', off: string | null = null) { this.handlers.set(id, fn); return `<button data-id="${id}" class="${cls}" ${off ? `disabled title="${esc(off)}"` : ''}>${label}</button>`; }
  private why(a: Action) { const e = check(this.view!.game!, this.seat, a); return e && this.w.errors[e]; }
  private do(id: string, label: string, a: Action, cls = '') { return this.btn(id, esc(label), () => this.act(a), cls, this.why(a)); }
  private draw() {
    const v = this.view, w = this.w; if (!v?.game) return;
    const s = v.game, p = this.seat, me = s.players[p], focus = (document.activeElement as HTMLElement | null)?.dataset?.id, had = this.root.contains(document.activeElement), top = this.root.querySelector('.body')?.scrollTop ?? 0;
    this.handlers.clear();
    const mine = actor(s) === p, tab = (t: Tab, label: string) => this.btn(`tab-${t}`, label, () => { this.tab = t; this.leaving = false; this.draw(); this.root.querySelector('.body')!.scrollTo(0, 0); }, `tab ${this.tab === t ? 'on' : ''} ${t === 'play' && mine && this.tab === 'board' ? 'call' : ''}`), end = me.out || s.phase.k === 'over', board = this.onboard ? tab('board', 'Board') : '';
    if (end && this.tab !== 'board') this.tab = 'play'; this.onboard?.(this.tab === 'board');
    const body = end ? this.play(s, p, mine) : this.tab === 'deeds' ? this.deeds(s, p) : this.tab === 'trade' ? this.trade(s, p) : this.play(s, p, mine);
    const f = w.flip, left = FLIPS - (v.room.flips?.[p] ?? 0), rage = f && this.onflip && !end && this.tab === 'play' ? `<div class="rage">${this.btn('flip', `${esc(f.button)} <small>${esc(f.left.replace('{n}', String(left)))}</small>`, () => { this.onflip!(p); }, '', left > 0 ? null : f.left.replace('{n}', '0'))}</div>` : '';
    this.root.innerHTML = `<header class="who">${badge(w, v.seats[p].token)}<b>${esc(this.names[p])}</b><strong>${w.money(me.cash)}</strong>${this.head}</header>
      <div class="body">${body}${this.extra}${rage}</div>${end ? (board && `<nav>${tab('play', 'Game')}${board}</nav>`) : `<nav>${tab('play', mine ? 'Your move' : 'Now')}${tab('deeds', `Deeds ${deedsOf(s, p).length}`)}${tab('trade', 'Trade')}${board}</nav>`}`;
    this.root.querySelector('.body')!.scrollTop = top; this.hand.show();
    if (had) (this.root.querySelector<HTMLElement>(`[data-id="${focus}"]:not(:disabled)`) ?? this.root.querySelector<HTMLElement>('.body button.main:not(:disabled),.body button:not(:disabled),nav button'))?.focus({ preventScroll: true });
  }

  private play(s: State, p: number, mine: boolean): string {
    const w = this.w, m = w.money, ph = s.phase, me = s.players[p], names = this.names, h = (k: Parameters<typeof say>[1], x = {}) => `<h2>${esc(say(w, k, x))}</h2>`, hint = (k: Parameters<typeof say>[1], x = {}) => `<p>${esc(say(w, k, x))}</p>`, t = (k: Parameters<typeof say>[1], x = {}) => say(w, k, x);
    const acts = (...b: string[]) => `<div class="acts">${b.join('')}</div>`;
    if (ph.k === 'over') return ph.winner === p ? h('t-win') : h('t-lose', { p: names[ph.winner] });
    if (me.out) return h('t-out') + hint('h-out');
    if (!mine) {
      const a = actor(s), space = ph.k === 'auction' || ph.k === 'buy' ? ph.space : me.pos;
      const what = ph.k === 'auction' ? `${ph.lot === 'deed' ? t('t-auction', { space: w.spaces[ph.space] }) : t('t-lot-auction', { thing: t(ph.lot) })}. ${ph.leader < 0 ? t('h-no-bid') : t('h-bid', { p: names[ph.leader], n: m(ph.bid) })}` : ph.k === 'trade' ? `${names[a]} is looking at a trade` : ph.k === 'debt' ? `${names[a]} is raising money` : ph.k === 'between' ? t('e-between', { p: names[a] }) : t('e-turn', { p: names[a] });
      const asked = s.calls.includes(p), call = this.why({ t: 'call' }), leave: Action = { t: 'leave' }, sale = ph.k === 'auction' ? bidders(w, s, this.tokens, names, p) + (check(s, p, leave) ? '' : acts(this.do('leave-bid', t('b-leave'), leave))) : '';
      return `<h2>${esc(what)}</h2>${sale}${acts(this.btn('call', esc(asked ? w.errors['already-next'] : t('b-call')), () => this.act({ t: 'call' }), '', call))}${deedCard(w, space, s, names)}`;
    }
    switch (ph.k) {
      case 'buy': {
        const short = priceOf(ph.space) - me.cash;
        return h('t-buy', { space: w.spaces[ph.space] }) + deedCard(w, ph.space, s, names) + acts(this.do('buy', t('b-buy', { n: m(priceOf(ph.space)) }), { t: 'buy' }, 'main'), this.do('decline', t('b-decline'), { t: 'decline' })) + (short > 0 ? hint('h-short', { n: m(short) }) : '');
      }
      case 'auction': {
        const low = minBid(ph.bid), set = (n: number) => { this.bid = Math.max(low, Math.min(me.cash, n)); this.draw(); }, step = (n: number) => this.btn(`up${n}`, `${n < 0 ? '−' : '+'}${Math.abs(n)}`, () => set(this.bid + n));
        return h(ph.lot === 'deed' ? 't-auction' : 't-lot-auction', { space: w.spaces[ph.space], thing: t(ph.lot === 'hotel' ? 'hotel' : 'house') }) + (ph.leader < 0 ? hint('h-no-bid') : hint('h-bid', { p: names[ph.leader], n: m(ph.bid) }))
          + `<div class="step">${step(-10)}${step(-1)}<b>${m(this.bid)}</b>${step(1)}${step(10)}${step(50)}</div>` + `<div class="acts pair">${this.do('bid', `Bid ${m(this.bid)}`, { t: 'bid', amount: this.bid }, 'main')}${this.do('pass', t('b-pass'), { t: 'pass' })}${this.do('leave-bid', t('b-leave'), { t: 'leave' })}</div>` + bidders(w, s, this.tokens, names, p) + hint('h-pass') + (ph.lot === 'deed' ? deedCard(w, ph.space, s, names) : '');
      }
      case 'claim': return h('t-claim', { thing: t(ph.lot === 'hotel' ? 'hotel' : 'house') }) + hint('h-claim', { p: names[ph.by] }) + acts(this.do('want', t('b-want'), { t: 'want' }, 'main'), this.do('skip', t('b-skip'), { t: 'skip' }));
      case 'place': return h('t-place', { thing: t(ph.lot === 'hotel' ? 'hotel' : 'house') }) + acts(...options(s, p).map((a, k) => (a.t === 'place' ? this.do(`p${k}`, w.spaces[a.space], a) : '')));
      case 'transfer': return h('t-transfer', { space: w.spaces[ph.space] }) + hint('h-transfer') + acts(this.do('keep', t('b-keep', { n: m(interest(ph.space)) }), { t: 'keep' }, 'main'), this.do('lift', t('b-lift', { n: m(unmortgageCost(ph.space)) }), { t: 'lift' }));
      case 'trade': {
        const list = (x: Side) => [...x.deeds.map(i => `${chip(w, i)}${esc(w.spaces[i])}${s.deeds[i].mortgaged ? ` <small>${esc(t('mortgaged'))}</small>` : ''}`), ...(x.cash ? [m(x.cash)] : []), ...(x.passes ? [`${x.passes} × ${esc(t('pass-card'))}`] : [])].map(x => `<li>${x}</li>`).join('');
        const err = this.why({ t: 'accept' });
        return `<h2>${esc(names[ph.from])} offers a trade</h2><div class="two"><div><h3>You get</h3><ul>${list(ph.give)}</ul></div><div><h3>You give</h3><ul>${list(ph.get)}</ul></div></div>` + acts(this.do('accept', 'Accept', { t: 'accept' }, 'main'), this.do('reject', 'No thanks', { t: 'reject' })) + (err ? `<p>${esc(err)}</p>` : '');
      }
      case 'debt': {
        const d = s.debts[0], raise = options(s, p).flatMap((a, k) => a.t === 'mortgage' ? [this.do(`r${k}`, `${w.spaces[a.space]}: ${t('b-mortgage', { n: '+' + m(mortgageValue(a.space)) })}`, a)] : a.t === 'sell' ? [this.do(`r${k}`, `${w.spaces[a.space]}: ${t('b-sell', { n: '+' + m(houseCost(a.space) / 2) })}`, a)] : a.t === 'strip' ? [this.do(`r${k}`, t('b-strip', { space: w.groups[a.group].name }), a)] : []);
        return h('t-debt', { n: m(d.amount), thing: t(`w-${d.why}`, { space: d.space === undefined ? '' : w.spaces[d.space] }) }) + hint('h-debt', { n: m(d.amount - me.cash) }) + acts(...raise, this.btn('quit', this.sure ? 'Press again to leave the game' : esc(t('b-give-up')), () => { if (this.sure) this.act({ t: 'giveUp' }); else { this.sure = true; this.draw(); } }, 'warn', this.why({ t: 'giveUp' })));
      }
      case 'between': return h('t-between') + hint('h-between') + acts(this.do('done', t('b-done'), { t: 'done' }, 'main'));
    }
    const can = options(s, p).some(a => a.t === 'build') ? hint('h-build') : '';
    const dice = cup(esc(t(this.view!.seats[p].pad >= 0 ? 'h-throw-stick' : 'h-throw')));
    if (ph.k === 'roll') return me.jail
      ? h('t-jail') + hint('h-jail', { n: me.tries + 1 }) + can + dice + acts(this.do('roll', t('b-try'), { t: 'roll' }, 'main small'), this.do('fine', t('b-fine', { n: m(JAIL_FEE) }), { t: 'payFine' }), ...(me.passes.length ? [this.do('card', t('b-pass-card'), { t: 'usePass' })] : []))
      : h(s.again ? 't-again' : 't-roll') + can + dice + acts(this.do('roll', t('b-roll'), { t: 'roll' }, 'main small'));
    return h(me.jail ? 't-manage-jail' : 't-manage', { space: w.spaces[me.pos] }) + can + acts(this.do('end', t('b-end'), { t: 'endTurn' }, 'main big'));
  }

  private deeds(s: State, p: number): string {
    const w = this.w, m = w.money, own = deedsOf(s, p), t = (k: Parameters<typeof say>[1], x = {}) => say(w, k, x), ok = (a: Action) => check(s, p, a) === null;
    // Leaving for good, at the bottom and with a second press.
    const quit = `<div class="quit">${this.btn('leave', esc(this.leaving ? t('h-quit', { p: this.names[p] }) : t('b-quit')), () => { if (this.leaving) this.act({ t: 'surrender' }); else { this.leaving = true; this.draw(); } }, 'warn', this.why({ t: 'surrender' }))}</div>`;
    if (!own.length) return `<p>${esc(t('h-no-deeds'))}</p>` + quit;
    const groups = [...GROUPS.map((_, g) => ({ g, name: w.groups[g].name, list: own.filter(i => groupOf(i) === g) })), { g: -1, name: t('others'), list: own.filter(i => groupOf(i) < 0) }];
    return `<p>${esc(t('h-stock', { a: s.houses, b: s.hotels }))}</p>` + groups.filter(g => g.list.length).map(({ g, name, list }) => {
      const full = g >= 0 && ownsGroup(s, p, g), strip: Action = { t: 'strip', group: g };
      return `<h3>${esc(name)} <small>${g < 0 ? '' : full ? esc(t('full-set')) : `${list.length} of ${groupSpaces(g).length}`}</small></h3>` + (g >= 0 && ok(strip) ? this.do(`x${g}`, t('b-strip', { space: name }), strip) : '') + list.map(i => {
        const d = s.deeds[i], b: string[] = [], build: Action = { t: 'build', space: i };
        if (full && !d.mortgaged && d.level < HOTEL) b.push(this.do(`b${i}`, t(d.level === HOTEL - 1 ? 'b-hotel' : 'b-build', { n: '−' + m(houseCost(i)) }), build));
        if (d.level) b.push(this.do(`s${i}`, t('b-sell', { n: '+' + m(houseCost(i) / 2) }), { t: 'sell', space: i }));
        if (d.mortgaged) b.push(this.do(`l${i}`, t('b-unmortgage', { n: '−' + m(unmortgageCost(i)) }), { t: 'unmortgage', space: i }));
        else if (!list.some(j => s.deeds[j].level)) b.push(this.do(`m${i}`, t('b-mortgage', { n: '+' + m(mortgageValue(i)) }), { t: 'mortgage', space: i }));
        const why = full && actor(s) === p && !d.mortgaged && d.level < HOTEL ? this.why(build) : null, info = d.mortgaged ? t('mortgaged') : BOARD[i].kind === 'utility' ? t('d-utility', { n: UTILITY_MULT[list.filter(j => BOARD[j].kind === 'utility').length] }) : `${t('d-rent')} ${m(rent(s, i))}`;
        return `<div class="row ${d.mortgaged ? 'dim' : ''}">${this.btn(`o${i}`, `${chip(w, i)}<b>${esc(w.spaces[i])}</b> ${pips(w, d.level)}<small>${esc(info)}${why ? `. ${esc(why)}` : ''}</small>`, () => { this.open = this.open === i ? -1 : i; this.draw(); }, 'name')}<span class="mini">${b.join('')}</span></div>${this.open === i ? deedCard(w, i, s, this.names) : ''}`;
      }).join('');
    }).join('') + quit;
  }

  private trade(s: State, p: number): string {
    const w = this.w, m = w.money, names = this.names, others = s.players.flatMap((q, i) => (i === p || q.out ? [] : [i])); if (!others.includes(this.to)) this.to = others[0];
    // The table may have changed since this offer was put together.
    this.give.deeds = this.give.deeds.filter(i => s.deeds[i].owner === p); this.get.deeds = this.get.deeds.filter(i => s.deeds[i].owner === this.to); this.give.cash = Math.min(this.give.cash, s.players[p].cash); this.get.cash = Math.min(this.get.cash, s.players[this.to].cash);
    const side = (id: string, who: number, x: Side, title: string) => {
      const step = (n: number) => this.btn(`${id}c${n}`, `${n > 0 ? '+' : '−'}${Math.abs(n)}`, () => { x.cash = Math.max(0, Math.min(s.players[who].cash, x.cash + n)); this.draw(); }), have = s.players[who].passes.length;
      const deeds = deedsOf(s, who).map(i => this.btn(`${id}d${i}`, `${chip(w, i)}${esc(w.spaces[i])}${s.deeds[i].mortgaged ? ` <small>${esc(say(w, 'mortgaged'))}</small>` : ''}`, () => { x.deeds = x.deeds.includes(i) ? x.deeds.filter(j => j !== i) : [...x.deeds, i]; this.draw(); }, x.deeds.includes(i) ? 'pick on' : 'pick', groupOf(i) >= 0 && groupSpaces(groupOf(i)).some(j => s.deeds[j].level) ? w.errors['trade-buildings'] : null));
      return `<div><h3>${title}</h3><div class="step">${step(-100)}${step(-10)}<b>${m(x.cash)}</b>${step(10)}${step(100)}</div><div class="picks">${deeds.join('')}${have ? this.btn(`${id}f`, `${x.passes} of ${have} ${esc(say(w, 'pass-card'))}`, () => { x.passes = (x.passes + 1) % (have + 1); this.draw(); }, x.passes ? 'pick on' : 'pick') : ''}</div></div>`;
    };
    const a: Action = { t: 'offer', to: this.to, give: this.give, get: this.get }, err = this.why(a), empty = !this.give.cash && !this.give.deeds.length && !this.give.passes && !this.get.cash && !this.get.deeds.length && !this.get.passes;
    return `<div class="picks">${others.map(i => this.btn(`to${i}`, `${badge(w, this.view!.seats[i].token)}${esc(names[i])}`, () => { this.to = i; this.get = blank(); this.draw(); }, i === this.to ? 'pick on' : 'pick')).join('')}</div>
      <div class="two">${side('g', p, this.give, 'You give')}${side('t', this.to, this.get, 'You get')}</div><div class="acts stay">${this.btn('send', 'Send the offer', () => this.act(a), 'main', err)}</div>${err && !(empty && actor(s) === p) ? `<p>${esc(err)}</p>` : ''}`;
  }
}
