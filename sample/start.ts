// Where the sample begins: a game that is already under way, chosen so that the first round shows rent, a purchase and a card.
import { newGame } from '../src/engine/engine.ts';
import type { State } from '../src/engine/types.ts';
export const SEED = Number(globalThis.process?.env?.SEED ?? 2379);
export function opening(seed = SEED): State {
  const s = newGame(4, seed); s.turn = 0; s.round = 6;
  const own: number[][] = [[1, 5, 14, 24], [6, 8, 9, 15, 31], [11, 13, 26, 28], [16, 18, 19, 39]], cash = [964, 187, 1088, 236], pos = [0, 17, 19, 34];
  own.forEach((l, p) => l.forEach(i => { s.deeds[i].owner = p; })); cash.forEach((c, p) => { s.players[p].cash = c; s.players[p].pos = pos[p]; });
  for (const [i, n] of [[6, 2], [8, 2], [9, 3], [16, 2], [18, 2], [19, 3]]) { s.deeds[i].level = n; s.houses -= n; } return s;
}
