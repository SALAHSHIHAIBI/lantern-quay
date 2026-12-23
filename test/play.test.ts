import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SKILLS, decide } from '../src/engine/bot.ts';
import { actor, alive, apply, check, deedsOf, newGame, options } from '../src/engine/engine.ts';
import { int } from '../src/engine/rng.ts';
import type { Action, State } from '../src/engine/types.ts';
import { invariants } from './helpers.ts';

test('random legal play never breaks a rule, including trades, shortages and calls for time', () => {
  for (let g = 0; g < 80; g++) {
    const r = { rng: g * 977 + 5 }; let s = newGame(2 + (g % 7), g);
    // Deal some deeds out, so that groups are completed and buildings run short.
    for (const i of Object.keys(s.deeds).map(Number)) if (int(r, 3)) s.deeds[i].owner = g % 2 ? int(r, s.players.length) : Math.floor((i / 40) * s.players.length);
    s.players.forEach(p => { p.cash = 4000; });
    for (let n = 0; n < 1500 && s.phase.k !== 'over'; n++) {
      if (int(r, 12) === 0) { const q = alive(s)[int(r, alive(s).length)]; if (check(s, q, { t: 'call' }) === null) { s = apply(s, q, { t: 'call' }).state; invariants(s); } }
      if (int(r, 400) === 0) { const q = alive(s)[int(r, alive(s).length)]; if (check(s, q, { t: 'surrender' }) === null) { s = apply(s, q, { t: 'surrender' }).state; invariants(s); assert.ok(s.players[q].out && !deedsOf(s, q).length); if (s.phase.k === 'over') break; } }
      const p = actor(s); let list = options(s, p).filter(a => a.t !== 'giveUp' || int(r, 10) === 0); if (!list.length) list = options(s, p);
      const builds = list.filter(a => a.t === 'build');
      let a: Action = builds.length && int(r, 2) ? builds[int(r, builds.length)] : list[int(r, list.length)];
      if (int(r, 4) === 0) {
        const to = int(r, s.players.length), pick = (q: number) => deedsOf(s, q).filter(() => int(r, 3) === 0);
        const o: Action = { t: 'offer', to, give: { cash: int(r, 200), deeds: pick(p), passes: int(r, 2) }, get: { cash: int(r, 200), deeds: pick(to), passes: 0 } };
        if (check(s, p, o) === null) a = o;
      }
      s = apply(s, p, a).state; invariants(s);
    }
  }
});
test('computer players finish every game, and the action log replays to the same ending', () => {
  for (let seed = 1; seed <= 60; seed++) {
    const n = 2 + (seed % 7); let s: State = newGame(n, seed); const log: [number, Action][] = [];
    while (s.phase.k !== 'over') { const p = actor(s), a = decide(s, SKILLS[p % 3]); log.push([p, a]); s = apply(s, p, a).state; assert.ok(log.length < 40000, `seed ${seed} never ends`); }
    assert.deepEqual(log.reduce((t, [p, a]) => apply(t, p, a).state, newGame(n, seed)), s);
  }
});
