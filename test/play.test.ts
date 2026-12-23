import assert from 'node:assert/strict';
import { test } from 'node:test';
import { decide } from '../src/engine/bot.ts';
import { actor, apply, check, deedsOf, newGame, options } from '../src/engine/engine.ts';
import { int } from '../src/engine/rng.ts';
import type { Action, State } from '../src/engine/types.ts';
import { invariants } from './helpers.ts';

test('random legal play never breaks a rule, including trades', () => {
  for (let g = 0; g < 60; g++) {
    const r = { rng: g * 977 + 5 }; let s = newGame(['A', 'B', 'C', 'D', 'E', 'F'].slice(0, 2 + (g % 5)), g, { roundCap: 40, dealt: 3 });
    for (let n = 0; n < 1500 && s.phase.k !== 'over'; n++) {
      const p = actor(s); let list = options(s, p).filter(a => a.t !== 'giveUp' || int(r, 10) === 0); if (!list.length) list = options(s, p);
      let a: Action = list[int(r, list.length)];
      if (int(r, 4) === 0) {
        const to = int(r, s.players.length), pick = (q: number) => deedsOf(s, q).filter(() => int(r, 3) === 0);
        const o: Action = { t: 'offer', to, give: { cash: int(r, 200), deeds: pick(p), flares: 0 }, get: { cash: int(r, 200), deeds: pick(to), flares: 0 } };
        if (check(s, p, o) === null) a = o;
      }
      s = apply(s, p, a).state; invariants(s);
    }
  }
});
test('bots finish every game mode, and the action log replays to the same ending', () => {
  for (const cfg of [{}, { roundCap: 0, tideEvery: 5, dealt: 0 }, { target: 4000, roundCap: 30 }, { auctions: false, fairPot: false }]) for (let seed = 1; seed <= 15; seed++) {
    const names = ['A', 'B', 'C', 'D']; let s: State = newGame(names, seed, cfg); const log: [number, Action][] = [];
    while (s.phase.k !== 'over') { const p = actor(s), a = decide(s, (['easy', 'steady', 'sharp'] as const)[p % 3]); log.push([p, a]); s = apply(s, p, a).state; assert.ok(log.length < 20000, `seed ${seed} never ends`); }
    assert.deepEqual(log.reduce((t, [p, a]) => apply(t, p, a).state, newGame(names, seed, cfg)), s);
  }
});
