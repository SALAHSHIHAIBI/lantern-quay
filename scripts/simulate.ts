// Plays many bot games. Usage: npm run simulate -- [games] [captains] [skill]
import { BOARD, DISTRICTS } from '../src/engine/board.ts';
import { decide, type Skill } from '../src/engine/bot.ts';
import { actor, apply, newGame, ownsDistrict } from '../src/engine/engine.ts';
import { invariants } from '../test/helpers.ts';
const [games = 2000, seats = 4] = process.argv.slice(2, 4).map(Number);
const skill = (process.argv[4] ?? 'steady') as Skill;
const mixed = process.argv[4] === 'mixed';
const skills: Skill[] = ['easy', 'steady', 'sharp'];
const wins = Array(seats).fill(0), bySkill: Record<string, number> = { easy: 0, steady: 0, sharp: 0 }, seen: Record<string, number> = { easy: 0, steady: 0, sharp: 0 };
const reasons: Record<string, number> = {}, tolls: Record<number, number> = {}, held = DISTRICTS.map(() => 0), heldWon = DISTRICTS.map(() => 0);
let actions = 0, rounds = 0, longest = 0, outs = 0, trades = 0, auctions = 0, beacons = 0, start = Date.now();
for (let g = 0; g < games; g++) {
  let s = newGame(Array.from({ length: seats }, (_, i) => `Bot ${i + 1}`), g + 1);
  const first = s.turn, who = s.players.map((_, i) => (mixed ? skills[(i + g) % 3] : skill));
  let n = 0;
  while (s.phase.k !== 'over') {
    const r = apply(s, actor(s), decide(s, who[actor(s)]));
    s = r.state; invariants(s);
    for (const e of r.events) {
      if (e.e === 'traded') trades++; if (e.e === 'auction') auctions++; if (e.e === 'out') outs++;
      if (e.e === 'build' && s.deeds[e.space].level === 4) beacons++;
      if (e.e === 'pay' && e.why.startsWith('the toll at')) { const i = BOARD.findIndex(b => e.why.endsWith(b.name)); tolls[i] = (tolls[i] ?? 0) + e.amount; }
    }
    if (++n > 20000) throw new Error(`Game with seed ${g + 1} never ends`);
  }
  actions += n; longest = Math.max(longest, n); rounds += s.round;
  const w = s.phase.winner; wins[(w - first + seats) % seats]++; bySkill[who[w]]++; who.forEach(k => seen[k]++);
  reasons[s.phase.reason] = (reasons[s.phase.reason] ?? 0) + 1;
  DISTRICTS.forEach((_, d) => s.players.forEach((_, p) => { if (ownsDistrict(s, p, d)) { held[d]++; if (p === w) heldWon[d]++; } }));
}
const pct = (n: number, d = games) => ((100 * n) / d).toFixed(1) + '%';
console.log(`${games} games, ${seats} captains, ${skill}, ${((Date.now() - start) / 1000).toFixed(1)}s, no rule broken`);
console.log('Wins by turn order   ', wins.map(w => pct(w)).join('  '));
if (mixed) console.log('Win rate by skill    ', skills.map(k => `${k} ${pct(bySkill[k], seen[k])}`).join('  '));
console.log('How games end        ', reasons);
console.log('Per game: rounds', (rounds / games).toFixed(1), ' actions', (actions / games).toFixed(0), `(longest ${longest})`, ' trades', (trades / games).toFixed(2), ' auctions', (auctions / games).toFixed(2), ' beacons', (beacons / games).toFixed(2), ' bankrupt', (outs / games).toFixed(2));
DISTRICTS.forEach((d, i) => console.log(d.name.padEnd(14), 'completed', pct(held[i]).padStart(6), ' owner won', held[i] ? pct(heldWon[i], held[i]) : '-', ' tolls/game', (BOARD.reduce((t, b, j) => t + (b.kind === 'pier' && b.district === i ? tolls[j] ?? 0 : 0), 0) / games).toFixed(0)));
