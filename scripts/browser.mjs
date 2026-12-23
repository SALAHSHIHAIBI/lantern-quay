// Builds the game with the throwaway second design, then plays it in a browser.
import { execFileSync } from 'node:child_process';
const run = (args, env = {}) => execFileSync(process.execPath, args, { stdio: 'inherit', env: { ...process.env, ...env } });
run(['scripts/build.mjs', 'test/designs/pond'], { OUT: 'dist-test' });
run(['--test', '--test-force-exit', '--test-timeout=300000', '--test-concurrency=1', 'test/browser/play.test.ts', 'test/browser/leave.test.ts', 'test/browser/online.test.ts', 'test/browser/show.test.ts', 'test/browser/throw.test.ts', 'test/browser/bid.test.ts', 'test/browser/cast.test.ts', 'test/browser/phone.test.ts', 'test/browser/sound.test.ts']);
