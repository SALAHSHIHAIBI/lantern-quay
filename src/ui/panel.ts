// One captain's controls. The phone shows this full screen; the big screen shows it for players on the sofa.
import { BOARD, DISTRICTS, FERRY_TOLL, PILOT_FEE, WORKS_MULT, districtSpaces, pierToll, priceOf } from '../engine/board.ts';
import { BID_STEP, actor, check, deedsOf, districtOf, fortune, lanternCost, options, ownsDistrict, pawnValue, redeemCost, tideLevel, toll } from '../engine/engine.ts';
import type { Action, Side, State } from '../engine/types.ts';
import type { View } from '../room/room.ts';
import { badge, coins, districtColor, esc, lights } from './look.ts';

type Tab = 'play' | 'deeds' | 'trade';
const blank = (): Side => ({ cash: 0, deeds: [], flares: 0 });

export class Panel {
  private root: HTMLElement;
  private act: (a: Action) => void;
  private handlers = new Map<string, () => void>();
  private tab: Tab = 'play';
  private to = -1; private give = blank(); private get = blank(); private sure = false;
  private view: View | null = null; private seat = -1; private key = '';
  constructor(root: HTMLElement, act: (a: Action) => void) {
    this.root = root;
    // One press, one action: ignore further presses until the table answers.
    this.act = a => { if (root.classList.contains('busy')) return; root.classList.add('busy'); setTimeout(() => this.free(), 4000); act(a); };
    root.addEventListener('click', e => {
      const b = (e.target as Element).closest<HTMLButtonElement>('button[data-id]');
      if (b && !b.disabled) this.handlers.get(b.dataset.id!)?.();
    });
  }
  free() { this.root.classList.remove('busy'); }
  /** Controller "back": leave a tab, or report that there was nothing to leave. */
  back(): boolean { if (this.tab === 'play') return false; this.tab = 'play'; this.draw(); return true; }
  update(view: View, seat: number) {
    this.view = view; this.seat = seat; this.free();
    const s = view.game!, key = `${seat}:${actor(s)}:${s.phase.k}`;
    if (key !== this.key) { this.key = key; this.tab = 'play'; this.sure = false; this.give = blank(); this.get = blank(); }
    this.draw();
  }
  private btn(id: string, label: string, fn: () => void, cls = '', off: string | null = null) {
    this.handlers.set(id, fn);
    return `<button data-id="${id}" class="${cls}" ${off ? `disabled title="${esc(off)}"` : ''}>${label}</button>`;
  }
  private do(id: string, label: string, a: Action, cls = '') {
    return this.btn(id, label, () => this.act(a), cls, check(this.view!.game!, this.seat, a));
  }
  private draw() {
    const v = this.view; if (!v?.game) return;
    const s = v.game, p = this.seat, me = s.players[p], focus = (document.activeElement as HTMLElement | null)?.dataset?.id;
    const hadFocus = this.root.contains(document.activeElement);
    this.handlers.clear();
    const mine = actor(s) === p, tab = (t: Tab, label: string) => this.btn(`tab-${t}`, label, () => { this.tab = t; this.draw(); }, this.tab === t ? 'tab on' : 'tab');
    const body = this.tab === 'deeds' ? this.deeds(s, p) : this.tab === 'trade' ? this.trade(s, p) : this.play(s, p, mine);
    this.root.innerHTML = `<header class="who">${badge(p, 40)}<b>${esc(me.name)}</b><span class="cash">${coins(me.cash)}<small> coins</small></span></header>
      <div class="body">${body}</div>${me.out || s.phase.k === 'over' ? '' : `<nav>${tab('play', mine ? 'Your move' : 'Now')}${tab('deeds', `Deeds (${deedsOf(s, p).length})`)}${tab('trade', 'Trade')}</nav>`}`;
    if (hadFocus) (this.root.querySelector<HTMLElement>(`[data-id="${focus}"]:not(:disabled)`) ?? this.root.querySelector<HTMLElement>('.body button:not(:disabled),nav button'))?.focus();
  }

  private play(s: State, p: number, mine: boolean): string {
    const ph = s.phase, me = s.players[p], names = s.players.map(q => esc(q.name));
    if (ph.k === 'over') return `<h2>${ph.winner === p ? 'You win!' : `${names[ph.winner]} wins`}</h2><p>${esc(ph.reason)}. Your fortune: ${coins(fortune(s, p))}.</p>`;
    if (me.out) return '<h2>You have run aground</h2><p>Thanks for sailing. You can watch the rest on the big screen.</p>';
    if (!mine) {
      const a = names[actor(s)];
      const what = ph.k === 'auction' ? `${a} is bidding on ${BOARD[ph.space].name}. High bid ${coins(ph.bid)}${ph.leader === p ? ', yours' : ''}.`
        : ph.k === 'trade' ? `${a} is thinking about a trade.` : ph.k === 'debt' ? `${a} is raising money to pay a debt.` : `${a} is playing.`;
      return `<h2>${what}</h2><p>Your fortune is ${coins(fortune(s, p))}. You can look over your deeds while you wait.</p>`;
    }
    switch (ph.k) {
      case 'buy': {
        const b = BOARD[ph.space], short = priceOf(ph.space) - me.cash;
        return `<h2>${b.name} is for sale</h2>${this.card(s, ph.space)}<div class="acts">${this.do('buy', `Buy for ${coins(priceOf(ph.space))}`, { t: 'buy' }, 'main')}
          ${this.do('decline', s.config.auctions ? 'Send to auction' : 'Leave it', { t: 'decline' })}</div>${short > 0 ? `<p>You are ${coins(short)} short. Pawning a deed could cover it.</p>` : ''}`;
      }
      case 'auction': {
        const bid = (n: number) => this.do(`bid${n}`, `Bid ${coins(ph.bid + n)}`, { t: 'bid', amount: ph.bid + n }, n === BID_STEP ? 'main' : '');
        return `<h2>${BOARD[ph.space].name}, usual price ${coins(priceOf(ph.space))}</h2><p>${ph.leader >= 0 ? `High bid ${coins(ph.bid)} from ${names[ph.leader]}` : 'No bids yet'}</p>
          <div class="acts">${bid(BID_STEP)}${bid(50)}${bid(100)}${this.do('pass', 'Drop out', { t: 'pass' })}</div>`;
      }
      case 'trade': {
        const list = (x: Side) => [...x.deeds.map(i => `${chip(i)}${BOARD[i].name}${s.deeds[i].pawned ? ' (pawned)' : ''}`), ...(x.cash ? [`${coins(x.cash)} coins`] : []), ...(x.flares ? [`${x.flares} flare`] : [])].map(t => `<li>${t}</li>`).join('');
        return `<h2>${names[ph.from]} offers a trade</h2><div class="two"><div><h3>You get</h3><ul>${list(ph.give)}</ul></div><div><h3>You give</h3><ul>${list(ph.get)}</ul></div></div>
          <div class="acts">${this.do('accept', 'Shake hands', { t: 'accept' }, 'main')}${this.do('reject', 'No thanks', { t: 'reject' })}</div>`;
      }
      case 'debt': {
        const d = s.debts[0], raise = options(s, p).flatMap((a, k) =>
          a.t === 'pawn' ? [this.do(`r${k}`, `Pawn ${BOARD[a.space].name} <b>+${coins(pawnValue(a.space))}</b>`, a)]
          : a.t === 'sell' ? [this.do(`r${k}`, `Sell light at ${BOARD[a.space].name} <b>+${coins(Math.floor(lanternCost(a.space) / 2))}</b>`, a)]
          : a.t === 'strip' ? [this.do(`r${k}`, `Sell all lights in ${DISTRICTS[a.district].name}`, a)] : []);
        return `<h2>You owe ${coins(d.amount)} for ${esc(d.why)}</h2><p>Raise ${coins(d.amount - me.cash)} more. It is paid as soon as you have enough.</p><div class="acts list">${raise.join('')}
          ${this.btn('quit', this.sure ? 'Tap again to leave the game' : 'Give up', () => { if (this.sure) this.act({ t: 'giveUp' }); else { this.sure = true; this.draw(); } }, 'warn')}</div>`;
      }
    }
    const lit = options(s, p).filter(a => a.t === 'build').length;
    const hint = lit ? `<p>You can light ${lit === 1 ? 'a pier' : `${lit} piers`}. See Deeds.</p>` : '';
    if (ph.k === 'roll') return me.fog
      ? `<h2>You are lost in the fog</h2><p>Roll a double to get out, try ${me.fogTries + 1} of 3. After a third miss you must pay the pilot.</p><div class="acts">${this.do('roll', 'Try for a double', { t: 'roll' }, 'main')}
        ${this.do('pilot', `Pay the pilot ${PILOT_FEE}`, { t: 'payPilot' })}${me.flares ? this.do('flare', 'Fire a flare', { t: 'useFlare' }) : ''}</div>`
      : `<h2>${s.again ? 'A double! Roll again' : 'Your turn'}</h2>${hint}<div class="acts">${this.do('roll', 'Roll the dice', { t: 'roll' }, 'main big')}</div>`;
    return `<h2>${me.fog ? 'Still in the fog' : `You are at ${BOARD[me.pos].name}`}</h2>${hint}<div class="acts">${this.do('end', 'End turn', { t: 'endTurn' }, 'main big')}</div>`;
  }

  private card(s: State, i: number): string {
    const b = BOARD[i], tide = 1 + 0.25 * tideLevel(s), f = (n: number) => coins(n * tide);
    let rows: [string, string][] = [];
    if (b.kind === 'pier') rows = [['Unlit', f(pierToll(b.price, 0))], ['Whole district', f(pierToll(b.price, 0) * 2)], ...[1, 2, 3, 4].map(l => [lights(l), f(pierToll(b.price, l))] as [string, string])];
    else if (b.kind === 'ferry') rows = [1, 2, 3].map(n => [`${n} ${n > 1 ? 'ferries' : 'ferry'}`, f(FERRY_TOLL[n])]);
    else rows = [1, 2].map(n => [n > 1 ? 'Both works' : 'One works', `${WORKS_MULT[n] * tide} × dice`]);
    return `<div class="deed" style="--c:${districtColor(i)}"><b>${b.kind === 'pier' ? `${DISTRICTS[b.district].name}, light costs ${DISTRICTS[b.district].lantern}` : 'Toll grows with each one you own'}</b><dl>${rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl></div>`;
  }

  private deeds(s: State, p: number): string {
    const own = deedsOf(s, p);
    if (!own.length) return '<h2>No deeds yet</h2><p>Land on a pier, ferry or works nobody owns and you can buy it.</p>';
    const groups = [...DISTRICTS.map((d, i) => ({ name: d.name, d: i, list: own.filter(j => districtOf(j) === i) })), { name: 'Ferries and works', d: -1, list: own.filter(j => districtOf(j) < 0) }];
    return `<p>Chandler's stock: ${s.lanterns} lanterns, ${s.beacons} beacons</p>` + groups.filter(g => g.list.length).map(g => {
      const full = g.d >= 0 && ownsDistrict(s, p, g.d);
      return `<h3>${chip(g.list[0])}${g.name} <small>${g.d < 0 ? '' : full ? 'complete' : `${g.list.length} of ${districtSpaces(g.d).length}`}</small></h3>` + g.list.map(i => {
        const d = s.deeds[i], b: string[] = [], ok = (a: Action) => check(s, p, a) === null;
        if (full && !d.pawned && d.level < 4) b.push(this.do(`b${i}`, `${d.level === 3 ? 'Beacon' : 'Lantern'} −${lanternCost(i)}`, { t: 'build', space: i }));
        if (d.level && ok({ t: 'sell', space: i })) b.push(this.do(`s${i}`, `Sell +${Math.floor(lanternCost(i) / 2)}`, { t: 'sell', space: i }));
        if (ok({ t: 'pawn', space: i })) b.push(this.do(`p${i}`, `Pawn +${pawnValue(i)}`, { t: 'pawn', space: i }));
        if (d.pawned) b.push(this.do(`m${i}`, `Redeem −${redeemCost(i)}`, { t: 'redeem', space: i }));
        const t = BOARD[i].kind === 'works' ? 'by dice' : `toll ${coins(toll(s, i))}`;
        const why = full && actor(s) === p && d.level < 4 ? check(s, p, { t: 'build', space: i }) : null;
        return `<div class="row"><span><b>${BOARD[i].name}</b><small>${d.pawned ? 'Pawned, no toll' : `${g.d < 0 ? '' : lights(d.level) + ', '}${t}`}${why && !d.pawned ? `. ${why}` : ''}</small></span><span class="mini">${b.join('')}</span></div>`;
      }).join('');
    }).join('');
  }

  private trade(s: State, p: number): string {
    const others = s.players.flatMap((q, i) => (i === p || q.out ? [] : [i]));
    if (!others.includes(this.to)) this.to = others[0];
    // The table may have changed since this offer was put together.
    this.give.deeds = this.give.deeds.filter(i => s.deeds[i].owner === p); this.get.deeds = this.get.deeds.filter(i => s.deeds[i].owner === this.to);
    this.give.cash = Math.min(this.give.cash, s.players[p].cash); this.get.cash = Math.min(this.get.cash, s.players[this.to].cash);
    const side = (id: string, who: number, x: Side, title: string) => {
      const step = (n: number) => this.btn(`${id}c${n}`, n > 0 ? `+${n}` : `−${-n}`, () => { x.cash = Math.max(0, Math.min(s.players[who].cash, x.cash + n)); this.draw(); });
      const deeds = deedsOf(s, who).map(i => this.btn(`${id}d${i}`, `${chip(i)}${BOARD[i].name}${s.deeds[i].pawned ? ' (pawned)' : ''}`, () => {
        x.deeds = x.deeds.includes(i) ? x.deeds.filter(j => j !== i) : [...x.deeds, i]; this.draw(); }, x.deeds.includes(i) ? 'pick on' : 'pick'));
      const fl = s.players[who].flares ? this.btn(`${id}f`, `${x.flares} of ${s.players[who].flares} flares`, () => { x.flares = (x.flares + 1) % (s.players[who].flares + 1); this.draw(); }, x.flares ? 'pick on' : 'pick') : '';
      return `<div><h3>${title}</h3><div class="step">${step(-100)}${step(-10)}<b>${coins(x.cash)}</b>${step(10)}${step(100)}</div><div class="picks">${deeds.join('')}${fl}</div></div>`;
    };
    const a: Action = { t: 'offer', to: this.to, give: this.give, get: this.get }, err = check(s, p, a);
    return `<div class="picks">${others.map(i => this.btn(`to${i}`, `${badge(i, 22)} ${esc(s.players[i].name)}`, () => { this.to = i; this.get = blank(); this.draw(); }, i === this.to ? 'pick on' : 'pick')).join('')}</div>
      <div class="two">${side('g', p, this.give, 'You give')}${side('t', this.to, this.get, 'You get')}</div><div class="acts">${this.btn('send', 'Make the offer', () => this.act(a), 'main', err)}</div>${err ? `<p>${esc(actor(s) === p ? err : 'You can offer trades on your own turn')}</p>` : ''}`;
  }
}
const chip = (i: number) => `<i class="chip" style="background:${districtColor(i)}"></i>`;
