// Plays many computer games and checks the rules after every action. Usage: npm run simulate -- [games] [players] [skill|mixed]
import { GROUPS } from '../src/engine/board.ts';
import { SKILLS, decide, type Skill } from '../src/engine/bot.ts';
import { actor, apply, newGame, ownsGroup } from '../src/engine/engine.ts';
import { invariants } from '../test/helpers.ts';
const [games = 1000, seats = 4] = process.argv.slice(2, 4).map(Number);
const mixed = process.argv[4] === 'mixed', skill = (mixed ? 'steady' : process.argv[4] ?? 'steady') as Skill;
const wins = Array(seats).fill(0), bySkill: Record<string, number> = {}, seen: Record<string, number> = {}, phases: Record<string, number> = {}, events: Record<string, number> = {};
const held = GROUPS.map(() => 0), heldWon = GROUPS.map(() => 0), LIMIT = 40000, rounds: number[] = [];
let actions = 0, unfinished = 0; const start = Date.now();
for (let g = 0; g < games; g++) {
  let s = newGame(seats, g + 1), n = 0;
  const first = s.turn, who = s.players.map((_, i) => (mixed ? SKILLS[(i + g) % 3] : skill));
  while (s.phase.k !== 'over' && n++ < LIMIT) {
    phases[s.phase.k] = (phases[s.phase.k] ?? 0) + 1;
    const r = apply(s, actor(s), decide(s, who[actor(s)]));
    s = r.state; invariants(s);
    for (const e of r.events) events[e.e] = (events[e.e] ?? 0) + 1;
  }
  actions += n; rounds.push(s.round);
  who.forEach(k => { seen[k] = (seen[k] ?? 0) + 1; });
  if (s.phase.k !== 'over') { unfinished++; continue; }
  const w = s.phase.winner; wins[(w - first + seats) % seats]++; bySkill[who[w]] = (bySkill[who[w]] ?? 0) + 1;
  GROUPS.forEach((_, k) => { if (ownsGroup(s, w, k)) heldWon[k]++; s.players.forEach((_, p) => { if (ownsGroup(s, p, k)) held[k]++; }); });
}
const pct = (n: number, d = games) => ((100 * n) / d).toFixed(1) + '%', per = (o: Record<string, number>) => Object.entries(o).map(([k, v]) => `${k} ${(v / games).toFixed(2)}`).join('  ');
rounds.sort((a, b) => a - b);
console.log(`${games} games, ${seats} players, ${process.argv[4] ?? skill}, ${actions} actions, ${((Date.now() - start) / 1000).toFixed(1)}s, no rule broken`);
console.log('Wins by turn order  ', wins.map(w => pct(w)).join('  '));
if (mixed) console.log('Win rate by skill   ', SKILLS.map(k => `${k} ${pct(bySkill[k] ?? 0, seen[k])}`).join('  '));
console.log('Rounds: middle', rounds[games >> 1], ' long', rounds[Math.floor(games * 0.95)], ' longest', rounds.at(-1), ' still going at the limit', unfinished);
console.log('Decisions per game  ', per(phases)); console.log('Events per game     ', per(events));
if (unfinished) process.exitCode = 1;
