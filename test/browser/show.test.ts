// How a game is shown: moving even where a computer asks for less, skipping, the 2D view, the host's pace, and trades nobody can miss.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { chromium, type Browser, type Page } from '@playwright/test';
import type { State } from '../../src/engine/types.ts';
import { open } from './table.ts';

const version = JSON.parse(readFileSync('package.json', 'utf8')).version, errors: string[] = [];
let b: Browser, t: Awaited<ReturnType<typeof open>>;
before(async () => { t = await open('dist-test/public', version, { think: 50 }); b = await chromium.launch({ channel: process.env.BROWSER_CHANNEL ?? 'msedge', args: ['--enable-gpu', '--ignore-gpu-blocklist'] }); });
after(async () => { await b?.close(); await t?.close(); });
async function screen(code: string, change: (s: State) => void, reducedMotion: 'reduce' | 'no-preference' = 'no-preference', seats: { kind: 'screen' | 'bot' | 'phone' }[] = [{ kind: 'screen' }, { kind: 'bot' }], design = 'classic') {
  const g = await t.setUp(code, design, seats, change), c = await b.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion }), p = await c.newPage();
  p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await p.addInitScript(x => localStorage.setItem('di-table', x), g.screen); await p.goto(t.url); await p.waitForSelector('#local [data-id]'); await until(p, 'window.game.info()?.calls > 0 && window.game.idle()'); return { p, c, g };
}
/** Waits for something to be true on the page. The page's own rules forbid Playwright's `waitForFunction`. */
const until = async (p: Page, what: string, ms = 45000) => { const end = Date.now() + ms; while (!(await p.evaluate(what).catch(() => false))) { if (Date.now() > end) assert.fail(`${what} (waited ${ms} ms)`); await new Promise(r => setTimeout(r, 50)); } };
const game = (p: Page) => p.evaluate('window.game.state()') as Promise<any>;
/** How many different places the first die and the camera are in over the next moments. */
const watch = (p: Page, ms: number) => p.evaluate(async n => { const bd = (window as any).game.board(), dice = new Set<string>(), eye = new Set<string>(), end = Date.now() + n; while (Date.now() < end) { dice.add(bd.dice[0].position.toArray().map((x: number) => x.toFixed(2)).join()); eye.add(bd.camera.position.toArray().map((x: number) => x.toFixed(2)).join()); await new Promise(r => setTimeout(r, 40)); } return { dice: dice.size, eye: eye.size }; }, ms);

test('a computer that asks for less motion still shows the throw, says so once, and can have everything', async () => {
  const { p, c } = await screen('SHWA', () => {}, 'reduce'); await p.waitForSelector('#tip:not([hidden])'); await p.screenshot({ path: 'test-results/show-tip.png' }); await p.waitForTimeout(1200);
  await p.click('#local [data-id=roll]'); const a = await watch(p, 2500); assert.ok(a.dice > 15, `the dice moved (${a.dice})`); assert.ok(a.eye < 4, `the camera held still (${a.eye})`);
  await p.click('[data-m=tipfull]'); assert.ok(await p.locator('#tip').isHidden()); const e = await watch(p, 2500); assert.ok(e.eye > 10, `now the camera moves (${e.eye})`);
  await p.reload(); await p.waitForSelector('#players:not([hidden])'); await p.waitForTimeout(800); assert.ok(await p.locator('#tip').isHidden(), 'it is said once'); await c.close();
});
test('skipping goes straight to the result, and only for this turn', async () => {
  const { p, c } = await screen('SHWB', () => {}); await p.click('#local [data-id=roll]'); await p.waitForTimeout(300); const t0 = Date.now(); await p.click('#skip'); await until(p, 'window.game.idle() && window.game.state().moves === 1', 4000); assert.ok(Date.now() - t0 < 2500, `${Date.now() - t0} ms`);
  assert.ok(await p.locator('#skip').isHidden()); assert.equal(await p.evaluate('window.game.board().jumping'), false); await c.close();
});
test('the 2D view can be chosen in the middle of a game and is remembered', async () => {
  const { p, c } = await screen('SHWC', () => {}); const was = JSON.stringify((await game(p)).game); await p.click('#menubtn'); await p.click('[data-m=settings]'); await p.click('[data-m=look]'); await until(p, `!document.body.classList.contains('solid') && window.game.idle() && window.game.info()?.calls > 0`);
  await p.click('[data-m=close]'); assert.equal(JSON.stringify((await game(p)).game), was); await p.screenshot({ path: 'test-results/show-2d.png' }); await p.click('#local [data-id=roll]'); assert.ok((await watch(p, 1500)).dice > 10); await until(p, 'window.game.idle() && window.game.state().moves === 1');
  await p.reload(); await p.waitForSelector('#players:not([hidden])'); assert.equal(await p.evaluate(() => document.body.classList.contains('solid')), false); await p.click('#menubtn'); await p.click('[data-m=settings]'); await p.click('[data-m=look]'); await until(p, `document.body.classList.contains('solid') && window.game.info()?.calls > 0`); await c.close();
});
test('the host sets the pace for everyone, and it stays', async () => {
  const { p, c } = await screen('SHWD', () => {}); await p.click('#menubtn'); await p.click('[data-m=settings]'); await p.click('[data-m=pace]'); await p.click('[data-m=pace]'); assert.match(await p.locator('[data-m=pace]').innerText(), /Fast/); await until(p, 'window.game.state().room.pace === "fast"'); await p.screenshot({ path: 'test-results/show-menu.png' });
  await p.waitForTimeout(500); await p.reload(); await p.waitForSelector('#local [data-id]'); assert.equal((await game(p)).room.pace, 'fast'); await p.click('#local [data-id=roll]'); await p.waitForTimeout(300); assert.equal(await p.evaluate('window.game.board().speed'), 2.6); await c.close();
});
for (const way of ['stop', 'side']) test(`an agreed trade is shown to everyone: ${way}`, async () => {
  const { p, c } = await screen(way === 'stop' ? 'SHWF' : 'SHWG', s => { for (const i of [1, 6]) s.deeds[i].owner = 0; for (const i of [3, 24]) s.deeds[i].owner = 1; s.back = { k: 'manage' }; s.phase = { k: 'trade', from: 1, to: 0, give: { cash: 120, deeds: [24], passes: 0 }, get: { cash: 0, deeds: [6], passes: 0 } }; });
  if (way === 'side') { await p.click('#menubtn'); await p.click('[data-m=settings]'); await p.click('[data-m=trades]'); await until(p, 'window.game.state().room.trades === "side"'); await p.click('[data-m=close]'); await p.waitForTimeout(300); }
  const t0 = Date.now(); await p.click('#local [data-id=accept]'); await p.waitForSelector('#trade:not([hidden])'); assert.match(await p.locator('#trade').innerText(), /Guildhall Square[\s\S]*Mill Street|Mill Street[\s\S]*Guildhall Square/); assert.equal(await p.locator('#trade.aside').count(), way === 'side' ? 1 : 0);
  await p.waitForTimeout(1900); await p.screenshot({ path: `test-results/show-trade-${way}.png` }); await until(p, 'window.game.idle()'); const took = Date.now() - t0; if (way === 'stop') assert.ok(took > 4500, `${took} ms`); else assert.ok(took < 3500, `${took} ms`);
  const d = (await game(p)).game.deeds; assert.deepEqual([d[24].owner, d[6].owner], [0, 1]); await c.close();
});
test('Manchester keeps moving while nobody plays, unless animations are off, and Classic rests', async () => {
  const drawn = async (p: Page) => { const n = 'window.game.board().gl.info.render.frame', a = await p.evaluate(n) as number; await p.waitForTimeout(1000); return (await p.evaluate(n) as number) - a; }, rests = async (p: Page) => { for (let k = 0; k < 15; k++) if (!(await drawn(p))) return true; return false; /* the camera settles first */ }, seats: { kind: 'screen' }[] = [{ kind: 'screen' }, { kind: 'screen' }];
  const { p, c } = await screen('SHWM', () => {}, 'no-preference', seats, 'manchester'); await p.waitForTimeout(3000); const lively = await drawn(p); assert.ok(lively > 10 && lively < 80, `the city lives (${lively})`);
  await p.evaluate("window.game.board().motion = 'off'"); assert.ok(await rests(p), 'and holds still when asked'); await c.close();
  const k = await screen('SHWK', () => {}, 'no-preference', seats); assert.ok(await rests(k.p), 'Classic draws nothing while nothing happens'); await k.c.close();
});
test('nothing went wrong on any page', () => assert.deepEqual(errors, []));

// The live site's network has told browsers to keep scripts for hours. Every file that can change must be asked for by its version.
test('a refresh after a new version never shows files kept from the old one', async () => {
  const p = await (await b.newContext()).newPage(), asked: string[] = []; p.on('request', r => { const u = new URL(r.url()); if (/\.(js|css)$/.test(u.pathname)) asked.push(u.pathname + u.search); });
  await p.goto(t.url); await p.waitForSelector('[data-m=host]'); const m = await (await b.newContext({ viewport: { width: 390, height: 844 }, screen: { width: 390, height: 844 }, isMobile: true, hasTouch: true })).newPage(); m.on('request', r => { const u = new URL(r.url()); if (/\.(js|css)$/.test(u.pathname)) asked.push(u.pathname + u.search); }); await m.goto(`${t.url}/join/ABCD`); await m.waitForSelector('#join:not([hidden])');
  assert.ok(asked.some(x => x.startsWith('/designs/classic/scene.js')) && asked.some(x => x.startsWith('/phone.js'))); assert.deepEqual(asked.filter(x => !x.startsWith('/chunks/') && !x.endsWith(`?v=${version}`)), []); await p.context().close(); await m.context().close();
});
