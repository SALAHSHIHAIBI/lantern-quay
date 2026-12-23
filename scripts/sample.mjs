// Builds the 3D sample into dist-sample/, as a page that needs no server of ours.
import { build } from 'esbuild'; import { copyFileSync, mkdirSync, rmSync } from 'node:fs';
rmSync('dist-sample', { recursive: true, force: true }); mkdirSync('dist-sample');
await build({ entryPoints: { sample: 'sample/main.ts' }, bundle: true, minify: true, format: 'esm', target: ['chrome111', 'firefox115', 'safari16.4'], outdir: 'dist-sample', logLevel: 'warning', define: { 'globalThis.process': 'undefined' } });
await build({ entryPoints: { sample: 'sample/sample.css' }, bundle: true, minify: true, outdir: 'dist-sample', loader: { '.woff2': 'dataurl' }, logLevel: 'warning' });
copyFileSync('sample/index.html', 'dist-sample/index.html');
