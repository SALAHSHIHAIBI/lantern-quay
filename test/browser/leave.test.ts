// People switch apps, close lids, lose signal and swap phones. The game has to carry on when they come back.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { chromium, type Browser, type Page } from '@playwright/test';
import { open } from './table.ts';

const version = JSON.parse(readFileSync('package.json', 'utf8')).version;
let b: Browser, t: Awaited<ReturnType<typeof open>>;
before(async () => { t = await open('dist-test/public', version, { think: 20, away: 1500, left: 800 }); b = await chromium.launch({ channel: process.env.BROWSER_CHANNEL ?? 'msedge', args: ['--enable-gpu', '--ignore-gpu-blocklist'] }); });
after(async () => { await b?.close(); await t?.close(); });
const moves = (p: Page) => p.evaluate('window.game.state()?.moves ?? -1') as Promise<number>;
const until = async (what: string, ms: number, ok: () => Promise<boolean>) => { const end = Date.now() + ms; while (!(await ok())) { if (Date.now() > end) assert.fail(`${what} (waited ${ms} ms)`); await new Promise(r => setTimeout(r, 60)); } };
async function table(code: string) {
  const g = await t.setUp(code, 'classic', [{ name: 'Ann', kind: 'phone' }, { kind: 'bot' }], () => {}), sc = await b.newContext({ viewport: { width: 1280, height: 720 } }), pc = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
  await sc.addInitScript(x => { localStorage.setItem('di-table', x); }, g.screen); await pc.addInitScript(([k, x]) => { if (!localStorage.getItem('was')) { localStorage.setItem(k, x); localStorage.setItem('was', '1'); } }, [`di-seat-${code}`, g.phone(0)]);
  return { code, screen: async () => { const p = await sc.newPage(); await p.goto(t.url); return p; }, phone: async (before?: (p: Page) => Promise<void>) => { const p = await pc.newPage(); await before?.(p); await p.goto(`${t.url}/join/${code}`); return p; }, end: async () => { await sc.close(); await pc.close(); } };
}
/** What a browser does to a page in the background: no more frames, until it is looked at again. */
const hide = (p: Page) => p.evaluate(`{ const w = window; w.kept = []; w.realFrame = w.requestAnimationFrame; w.requestAnimationFrame = f => w.kept.push(f); Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }`);
const unhide = (p: Page) => p.evaluate(`{ const w = window; w.requestAnimationFrame = w.realFrame.bind(w); delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); for (const f of w.kept) w.requestAnimationFrame(f); }`);
const press = (p: Page) => p.click('#panel:not(.busy) .body .main:not(:disabled)', { timeout: 9000 });

test('both close and come back: the game is where it was, and plays on', async () => {
  const g = await table('LVBC'), tv = await g.screen(), ph = await g.phone(); await press(ph); await tv.close(); await ph.close();
  const tv2 = await g.screen(), ph2 = await g.phone(); await tv2.waitForSelector('#players:not([hidden])'); const n = await moves(tv2); assert.ok(n >= 1); await press(ph2); await until('the game goes on', 45000, async () => (await moves(tv2)) > n); await g.end();
});
test('the big screen is in a background tab: phones are not held up', async () => {
  const g = await table('LVBD'), tv = await g.screen(), ph = await g.phone(); await ph.waitForSelector('#panel .body .main'); await tv.waitForSelector('#players:not([hidden])'); await hide(tv);
  const t0 = Date.now(); await press(ph); await press(ph); await press(ph).catch(() => {}); assert.ok(Date.now() - t0 < 9000, `three presses took ${Date.now() - t0} ms`);
  // The computer may be in the middle of its turn, and a watched screen shows all of that at the usual pace.
  await unhide(tv); await until('the screen catches up', 40000, () => tv.evaluate('window.game.idle()') as Promise<boolean>); await g.end();
});
test('a throw is under way when the big screen goes to the background', async () => {
  const g = await table('LVBF'), tv = await g.screen(), ph = await g.phone(); await tv.waitForSelector('#players:not([hidden])'); await press(ph); await until('the throw starts', 5000, async () => !(await tv.evaluate('window.game.idle()'))); await tv.waitForTimeout(300); await hide(tv);
  await until('the phone may go on', 5000, async () => (await ph.locator('#panel:not(.busy) .body .main:not(:disabled)').count()) > 0); await g.end();
});
test('a connection that died without a word is replaced', async () => {
  const g = await table('LVBG'); let dead = false, n = 0;
  const ph = await g.phone(p => p.routeWebSocket(/\/ws$/, ws => { const mine = ++n, s = ws.connectToServer(); ws.onMessage(m => { if (!dead || mine > 1) s.send(m); }); s.onMessage(m => { if (!dead || mine > 1) ws.send(m); }); })), tv = await g.screen();
  await ph.waitForSelector('#panel .body .main'); await tv.waitForSelector('#players:not([hidden])'); dead = true; await hide(ph); await unhide(ph);
  await until('the phone connects again', 8000, async () => n > 1); const m = await moves(tv); await press(ph); await until('its press counts', 45000, async () => (await moves(tv)) > m); await g.end();
});
test('the graphics chip is taken away and given back', async () => {
  const g = await table('LVBH'), tv = await g.screen(); await tv.waitForSelector('#players:not([hidden])'); await tv.waitForFunction('window.game.info()?.calls > 0'); await tv.evaluate('window.old = 1');
  await tv.evaluate(`{ const gl = document.getElementById('board').getContext('webgl2'), x = gl.getExtension('WEBGL_lose_context'); x.loseContext(); setTimeout(() => x.restoreContext(), 300); }`);
  await until('a fresh picture', 12000, async () => tv.evaluate('!window.old && window.game?.info()?.calls > 0').catch(() => false) as Promise<boolean>); await g.end();
});
test('the only player is away: the screen says how to come back, and another phone can take the seat', async () => {
  const g = await table('LVBJ'), tv = await g.screen(), ph = await g.phone(); await ph.waitForSelector('#panel .body .main'); await tv.waitForSelector('#players:not([hidden])'); await ph.close();
  await tv.waitForSelector('#away:not([hidden]) svg', { timeout: 5000 }); assert.match(await tv.locator('#away').innerText(), /Ann/);
  const c = await b.newContext({ viewport: { width: 390, height: 844 } }), p = await c.newPage(); await p.goto(`${t.url}/join/${g.code}`); await p.fill('#name', 'Ann'); await p.click('#join form button'); await tv.click('#knocks [data-admit]'); await press(p);
  await until('the game goes on', 45000, async () => (await moves(tv)) > 0); assert.ok(await tv.locator('#away').isHidden()); await c.close(); await g.end();
});
test('a phone that opens the plain address goes back to its seat', async () => {
  const g = await t.setUp('LVBK', 'classic', [{ name: 'Ann', kind: 'phone' }, { kind: 'bot' }], () => {}), c = await b.newContext({ viewport: { width: 390, height: 844 }, screen: { width: 390, height: 844 }, hasTouch: true, isMobile: true }), p = await c.newPage();
  await p.addInitScript(x => localStorage.setItem('di-seat-LVBK', x), g.phone(0)); await p.goto(t.url); await press(p); await c.close();
});
