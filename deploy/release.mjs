// Releases the version in package.json: every check, a tag, then a safe switch on the server.
//   npm run release              checks, tags and puts the version online
//   npm run release -- back      goes back to the version before
// Where it goes is in deploy/private.json, which is never committed. See private.example.json.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const site = JSON.parse(readFileSync('deploy/private.json', 'utf8')), { version } = JSON.parse(readFileSync('package.json', 'utf8')), tag = `v${version}`;
const run = (cmd, args, opts = {}) => execFileSync(cmd, args, { stdio: 'inherit', ...opts }), read = (cmd, ...args) => execFileSync(cmd, args, { encoding: 'utf8' }).trim();
const node = (...args) => run(process.execPath, args);
const inLinux = p => '/mnt/' + resolve(p).replace(/^(\w):/, (_, d) => d.toLowerCase()).replaceAll('\\', '/');
const server = (...args) => run('wsl.exe', ['-d', site.distro, '-u', 'root', '--', 'env', `NAME=${site.name}`, `HOST=${site.host}`, `PORT=${site.port}`, `SPARE=${site.sparePort}`, `FOLDER=${site.folder}`, `NODE=${site.node}`, 'bash', inLinux('deploy/server.sh'), ...args]);

if (process.argv[2] === 'back') { server('back'); process.exit(0); }
if (read('git', 'status', '--porcelain')) throw new Error('Commit your changes first.');
if (read('git', 'branch', '--show-current') !== 'main') throw new Error('Releases are made from main.');
if (read('git', 'tag', '-l', tag)) throw new Error(`${tag} has been released already. Raise the version in package.json.`);

console.log('\n1. Checks');
node('node_modules/typescript/bin/tsc', '--noEmit');
node('--test', '--test-force-exit', '--test-timeout=120000', ...read('git', 'ls-files', 'test/*.test.ts').split('\n').filter(f => !f.includes('browser')));
node('scripts/simulate.ts', '500', '4', 'mixed');
node('scripts/browser.mjs');
console.log('\n2. Build and tag'); node('scripts/build.mjs'); run('git', ['tag', '-a', tag, '-m', `Version ${version}`]);
try { console.log('\n3. Server'); server('release', version, inLinux('.')); } catch (e) { run('git', ['tag', '-d', tag]); throw e; }
run('git', ['push', 'origin', 'main', tag]);
console.log(`\nVersion ${version} is online at https://${site.host}`);
