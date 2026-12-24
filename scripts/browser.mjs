// Builds the game with the throwaway second design, then plays it in a browser.
//   node scripts/browser.mjs               every browser test
//   node scripts/browser.mjs play show     only these, and always one real game on a big screen and a phone
import { execFileSync } from 'node:child_process';
const run = (args, env = {}) => execFileSync(process.execPath, args, { stdio: 'inherit', env: { ...process.env, ...env } });
// Most of the time goes into watching a game at its own pace, so a few run side by side. The longest go first.
const ALL = ['online', 'play', 'sound', 'throw', 'show', 'flip', 'leave', 'phone', 'cast', 'bid'], asked = process.argv.slice(2), odd = asked.filter(x => !ALL.includes(x)); if (odd.length) throw new Error(`There is no browser test called ${odd.join(', ')}`);
const test = (names, ...more) => run(['--test', '--test-force-exit', '--test-timeout=300000', `--test-concurrency=${process.env.SIDE_BY_SIDE ?? 3}`, ...more, ...names.map(n => `test/browser/${n}.test.ts`)]);
run(['scripts/build.mjs', 'test/designs/pond'], { OUT: 'dist-test' });
test(process.argv.length > 2 ? ALL.filter(x => asked.includes(x)) : ALL);
if (asked.length && !asked.includes('play')) test(['play'], '--test-name-pattern=classic: a phone');
