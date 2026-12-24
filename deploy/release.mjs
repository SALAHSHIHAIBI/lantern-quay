// Releases the version in package.json: every check, a tag, then a safe switch on the server.
//   npm run release              checks, tags and puts the version online. A small change is tested only where it matters
//   npm run release -- full      the same, but tests everything
//   npm run release -- back      goes back to the version before
// Where it goes is in deploy/private.json, which is never committed. See private.example.json.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { affected } from '../scripts/affected.mjs';
import { check } from '../scripts/private.mjs';

const site = JSON.parse(readFileSync('deploy/private.json', 'utf8')), { version } = JSON.parse(readFileSync('package.json', 'utf8')), tag = `v${version}`;
const run = (cmd, args, opts = {}) => execFileSync(cmd, args, { stdio: 'inherit', ...opts }), read = (cmd, ...args) => execFileSync(cmd, args, { encoding: 'utf8' }).trim();
const node = (...args) => run(process.execPath, args);
const inLinux = p => '/mnt/' + resolve(p).replace(/^(\w):/, (_, d) => d.toLowerCase()).replaceAll('\\', '/');
const server = (...args) => run('wsl.exe', ['-d', site.distro, '-u', 'root', '--', 'env', `NAME=${site.name}`, `HOST=${site.host}`, `PORT=${site.port}`, `SPARE=${site.sparePort}`, `FOLDER=${site.folder}`, `NODE=${site.node}`, 'bash', inLinux('deploy/server.sh'), ...args]);

if (process.argv[2] === 'back') { server('back'); process.exit(0); }
if (read('git', 'status', '--porcelain')) throw new Error('Commit your changes first.');
if (read('git', 'branch', '--show-current') !== 'main') throw new Error('Releases are made from main.');
check();
if (read('git', 'tag', '-l', tag)) throw new Error(`${tag} has been released already. Raise the version in package.json.`);

// What changed since the last version that went online decides how much has to be tested.
const last = read('git', 'describe', '--tags', '--abbrev=0', '--match', 'v*'), bare = f => { const j = JSON.parse(f); delete j.version; if (j.packages?.['']) delete j.packages[''].version; return JSON.stringify(j); };
const files = read('git', 'diff', '--name-only', '--no-renames', last, 'HEAD').split('\n').filter(f => f && !(/^package(-lock)?\.json$/.test(f) && bare(read('git', 'show', `${last}:${f}`)) === bare(readFileSync(f, 'utf8'))));
const { tests, full } = process.argv[2] === 'full' ? { full: 'you asked for it' } : affected(files);
console.log(full ? `\n1. Full checks, because of: ${full}` : `\n1. Quick checks of what changed since ${last}: ${tests.join(', ') || 'one game'}`);
node('node_modules/typescript/bin/tsc', '--noEmit');
node('--test', '--test-force-exit', '--test-timeout=120000', ...read('git', 'ls-files', 'test/*.test.ts').split('\n').filter(f => !f.includes('browser')));
if (full) node('scripts/simulate.ts', '500', '4', 'mixed');
node('scripts/browser.mjs', ...(full ? [] : tests.length ? tests : ['bid']));
console.log('\n2. Build and tag'); node('scripts/build.mjs'); run('git', ['tag', '-a', tag, '-m', `Version ${version}`]);
try { console.log('\n3. Server'); server('release', version, inLinux('.')); } catch (e) { run('git', ['tag', '-d', tag]); throw e; }
run('git', ['push', 'origin', 'main', tag]);
console.log(`\nVersion ${version} is online at https://${site.host}`);
