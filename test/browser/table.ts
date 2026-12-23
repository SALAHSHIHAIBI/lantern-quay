// A real server on this computer for browser checks, with games set up as needed.
import { createHash, randomUUID } from 'node:crypto';
import { newGame } from '../../src/engine/engine.ts';
import type { State } from '../../src/engine/types.ts';
import { createApp } from '../../src/server/app.ts';
import { Store, openEmbedded } from '../../src/server/store.ts';
import { FORMAT, type Seat } from '../../src/table/table.ts';

const hash = (s: string) => createHash('sha256').update(s).digest('hex');
export async function open(publicDir: string, version: string, pace = {}) {
  const store = new Store(await openEmbedded()), app = createApp({ store, publicDir, base: 'http://localhost', version, pace, limits: { messages: 5000, newTables: 500 } });
  const port = await app.listen(0, '127.0.0.1');
  return {
    url: `http://127.0.0.1:${port}`, close: () => app.close(), store,
    /** Saves a game as if it had been played, and gives back what a screen and a phone need to open it. */
    async setUp(code: string, design: string, seats: Partial<Seat>[], change: (s: State) => void) {
      const state = newGame(seats.length, 3); state.turn = 0; change(state);
      const full = seats.map((s, i): Seat => ({ name: '', kind: 'screen', skill: 'steady', token: i, auto: false, pad: -1, ...s, key: hash(`phone-${code}-${i}`) }));
      await store.save({ game: { id: randomUUID(), code, status: 'playing', design, screen: hash('screen-' + code), seats: full, seed: 3, start: state, state, moves: 0, format: FORMAT, room: { paused: '', asked: [] } } });
      return { screen: JSON.stringify({ code, key: 'screen-' + code }), phone: (i: number) => `phone-${code}-${i}` };
    },
  };
}
/** A busy late game: every deed owned, houses, hotels and mortgages about, and someone in jail. */
export function late(s: State) {
  const n = s.players.length; Object.keys(s.deeds).map(Number).forEach((i, k) => { s.deeds[i].owner = [0, 0, 1, 2, 3, 3, 3, 4, 4, 4, 5, 5, 0, 0, 0, 1, 1, 6, 6, 6, 2, 2, 2, 7, 7, 3, 7, 4][k % 28] % n; });
  const own = (list: number[], p: number, level: number) => { for (const i of list) { s.deeds[i] = { owner: p, level, mortgaged: false }; if (level === 5) s.hotels--; else s.houses -= level; } };
  own([1, 3], 0, 5); own([6, 8, 9], 1, 3); own([16, 18, 19], 0, 4); own([37, 39], 1, 2); own([31, 32, 34], 0, 0); s.deeds[5].mortgaged = s.deeds[12].mortgaged = true;
  s.players.forEach((p, i) => { p.pos = [24, 24, 10, 10, 39, 0, 17, 30][i]; p.cash = 340 + i * 215; }); if (s.players[2]) s.players[2].jail = true; s.players[0].passes = [0]; s.decks[0] = s.decks[0].filter(c => c !== 8); s.round = 23;
}
