import { build } from 'esbuild';
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
const out = 'dist/public';
mkdirSync(out, { recursive: true });
// chrome85 covers Samsung and LG TVs from 2022 on.
const web = { bundle: true, target: ['chrome85', 'safari15'], format: 'iife', minify: true, logLevel: 'warning' };
await build({ ...web, entryPoints: { tv: 'src/tv/tv.ts', phone: 'src/phone/phone.ts' }, outdir: out, define: { LOCAL: 'false' } });
await build({ ...web, entryPoints: { tv: 'src/tv/tv.css', phone: 'src/phone/phone.css' }, outdir: out });
cpSync('src/tv/tv.html', `${out}/tv.html`); cpSync('src/phone/phone.html', `${out}/phone.html`);
await build({ entryPoints: ['src/server/server.ts'], outfile: 'dist/server.mjs', bundle: true, platform: 'node', format: 'esm', target: 'node18', logLevel: 'warning',
  banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" } });
// The same big screen with the table inside the page: one file, no server, no phones.
const js = (await build({ ...web, minify: false, entryPoints: ['src/tv/tv.ts'], write: false, define: { LOCAL: 'true' } })).outputFiles[0].text.replaceAll('</script', '<\\/script');
const css = readFileSync(`${out}/tv.css`, 'utf8');
writeFileSync('dist/lantern-quay.html', readFileSync('src/tv/tv.html', 'utf8')
  .replace('<link rel="stylesheet" href="/tv.css">', () => `<style>${css}</style>`).replace('<script src="/tv.js"></script>', () => `<script>${js}</script>`));
console.log('Built dist/');
