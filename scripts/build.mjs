// Builds dist/: the server, the pages, and every design folder. Extra design folders can be named after the command, as the tests do.
import { build } from 'esbuild';
import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';

const VERSION = JSON.parse(readFileSync('package.json', 'utf8')).version, out = process.env.OUT ?? 'dist', web = join(out, 'public'), define = { VERSION: JSON.stringify(VERSION) };
rmSync(out, { recursive: true, force: true }); mkdirSync(web, { recursive: true });
const folders = [...readdirSync('src/designs').map(d => join('src/designs', d)), ...process.argv.slice(2)].filter(d => existsSync(join(d, 'words.ts')));
const designs = folders.map(d => basename(d)).sort((a, b) => +(b === 'classic') - +(a === 'classic'));

const { problems } = await import('../src/client/say.ts');
for (const d of folders) {
  const w = (await import('file://' + resolve(d, 'words.ts').replaceAll('\\', '/'))).default, bad = problems(w);
  if (w.id !== basename(d)) bad.push(`its id is "${w.id}"`);
  if (bad.length) { console.error(`Design ${d} is not complete:\n  ${bad.join('\n  ')}`); process.exit(1); }
}
const pages = { bundle: true, minify: true, target: ['chrome111', 'edge111', 'firefox115', 'safari16.4'], logLevel: 'warning', loader: { '.woff2': 'file', '.glb': 'file', '.webp': 'file', '.mp3': 'file' }, assetNames: 'assets/[name]-[hash]', publicPath: '/', define };
const entries = Object.fromEntries(folders.flatMap(d => ['words', 'scene', 'sounds'].filter(f => existsSync(join(d, `${f}.ts`))).map(f => [`designs/${basename(d)}/${f}`, join(d, `${f}.ts`)])));
await build({ ...pages, format: 'esm', splitting: true, chunkNames: 'chunks/[name]-[hash]', entryPoints: { screen: 'src/client/screen.ts', phone: 'src/client/phone.ts', ...entries }, outdir: web });
await build({ ...pages, entryPoints: { screen: 'src/client/screen.css', phone: 'src/client/phone.css', ...Object.fromEntries(folders.map(d => [`designs/${basename(d)}/style`, join(d, 'style.css')])) }, outdir: web });
// The network in front of the site may tell browsers to keep scripts and styles for hours, whatever the server says. Pages are never kept, so
// they ask for this version's files by name, and a normal refresh always brings the newest game.
for (const f of ['screen.html', 'phone.html']) writeFileSync(join(web, f), readFileSync(join('src/client', f), 'utf8').replace(/"(\/\w+\.(?:js|css))"/g, `"$1?v=${VERSION}"`));
copyFileSync('src/client/icon.svg', join(web, 'icon.svg'));
// What commentators say. The names come from the words, so the pages can find them.
for (const d of folders) if (existsSync(join(d, 'talk'))) cpSync(join(d, 'talk'), join(web, 'designs', basename(d), 'talk'), { recursive: true, filter: f => !f.endsWith('.md') });
// A design without recordings plays its notes.
for (const d of folders) if (!existsSync(join(d, 'sounds.ts'))) writeFileSync(join(web, 'designs', basename(d), 'sounds.js'), 'export default {};');
writeFileSync(join(web, 'designs.json'), JSON.stringify(designs));
await build({ entryPoints: ['src/server/main.ts'], outfile: join(out, 'server.mjs'), bundle: true, platform: 'node', format: 'esm', target: 'node22', logLevel: 'warning', define, external: ['pg-native', '@electric-sql/pglite'],
  banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" } });
console.log(`Built ${out}/ version ${VERSION} with ${designs.join(', ')}`);
