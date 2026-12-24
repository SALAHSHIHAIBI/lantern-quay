// Playing and looking at the board on one phone: the board is a tab, and the controls stay exactly as they were.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { chromium, type Browser, type Page } from '@playwright/test';
import { late, open } from './table.ts';

const errors: string[] = []; let b: Browser, t: Awaited<ReturnType<typeof open>>;
before(async () => { t = await open('dist-test/public', (await import('../../package.json', { with: { type: 'json' } })).default.version, { think: 50 }); b = await chromium.launch({ channel: process.env.BROWSER_CHANNEL ?? 'msedge', args: ['--enable-gpu', '--ignore-gpu-blocklist'] }); });
after(async () => { await b?.close(); await t?.close(); });
const until = async (what: string, f: () => Promise<unknown>, ms = 45000) => { const end = Date.now() + ms; while (!(await f().catch(() => false))) { if (Date.now() > end) assert.fail(`${what} (waited ${ms} ms)`); await new Promise(r => setTimeout(r, 50)); } };
async function phone(code: string, w: number, h: number, players = 4, design = 'classic') {
  const g = await t.setUp(code, design, Array.from({ length: players }, (_, i) => (i ? { kind: 'bot' as const } : { kind: 'phone' as const, name: 'Sal' })), s => { late(s); s.phase = { k: 'roll' }; });
  const c = await b.newContext({ viewport: { width: w, height: h }, screen: { width: w, height: h }, hasTouch: true, isMobile: true }), p = await c.newPage(); p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await p.addInitScript(([k, v]) => { localStorage.setItem(k, v); }, [`di-seat-${code}`, g.phone(0)]); await p.goto(`${t.url}/join/${code}`); await p.waitForSelector('#panel:not([hidden]) nav');
  return { p, c, board: () => p.frames().find(f => f !== p.mainFrame())! };
}
const nav = (p: Page) => p.locator('#panel nav button').evaluateAll(l => l.map(e => { const r = e.getBoundingClientRect(); return [r.top, r.bottom, r.height].map(Math.round); }));
const idle = (f: () => { evaluate(js: string): Promise<unknown> }) => until('the board is ready', async () => f().evaluate('window.game?.state()?.game && window.game.idle() && window.game.info()?.calls > 0'));

const sizes: [string, number, number, number][] = [['small', 320, 568, 4], ['usual', 390, 750, 4], ['large', 430, 860, 8], ['sideways', 740, 340, 4], ['wide', 900, 400, 8]];
for (const [i, [name, w, h, players]] of sizes.entries()) test(`a ${name} phone, ${w} by ${h}: the tabs stay put, and everything fits`, async () => {
  const { p, c, board } = await phone(`PHN${'BCDFG'[i]}`, w, h, players), look = (x: string) => p.screenshot({ path: `test-results/phone-${name}-${x}.png` }); await look('play'); const at = await nav(p);
  const cup = (await p.locator('.cup').boundingBox())!; assert.ok(cup.y + cup.height <= at[0][0] + 1, 'the dice can be reached without scrolling'); assert.ok(at.every(r => r[2] >= 40 && r[1] <= h), 'tabs are big enough to press');
  await p.click('[data-id=tab-board]'); await idle(board); await p.waitForTimeout(1200); await look('board'); assert.deepEqual((await nav(p)).map(r => r[0]), at.map(r => r[0])); assert.equal(await p.evaluate('document.documentElement.scrollWidth - innerWidth'), 0);
  const f = board(); assert.equal(await f.evaluate(() => ['menubtn', 'local', 'lobby', 'menu'].filter(x => document.getElementById(x)!.getClientRects().length).join()), '', 'only the board is in there'); assert.ok(await p.locator('#panel .who').isHidden() || await p.locator('#panel .who').evaluate(e => getComputedStyle(e).visibility === 'hidden'));
  // Names on the spaces are large enough to read: a space is at least 50 pixels wide.
  assert.ok(await f.evaluate(() => { const bd = (window as any).game.board(); return bd.unit / bd.zoom; }) as number > 49.9); await f.click('#whole'); await p.waitForTimeout(1800); await look('whole'); await f.click('#whole');
  await p.click('[data-id=tab-play]'); assert.ok(await p.locator('#map').isHidden()); assert.ok(await p.locator('.cup').isVisible()); assert.deepEqual(await nav(p), at); await c.close();
});
test('roll, look, and go back in the middle of it: the controls answer at once', async () => {
  const { p, c, board } = await phone('PHNK', 390, 750); await p.click('[data-id=tab-board]'); await idle(board); assert.match((await p.locator('[data-id=tab-play]').getAttribute('class'))!, /call/); await p.click('[data-id=tab-play]');
  await p.click('[data-id=roll]'); await p.click('[data-id=tab-board]'); await p.waitForTimeout(500);
  // The phone's own Back button returns to the controls and stays in the game.
  await p.goBack(); assert.ok(await p.locator('#map').isHidden()); assert.match(p.url(), /join\/PHNK$/); const says = () => p.locator('#panel h2').first().innerText();
  // One roll in six is a double, and then the dice are there again.
  await until('the roll is over', async () => !(await p.locator('#panel.busy').count()) && (!(await p.locator('.cup').count()) || /double/.test(await says())), 3000);
  for (let k = 0; k < 6; k++) { await p.click('[data-id=tab-board]'); await p.click('[data-id=tab-deeds]'); } assert.ok(await p.locator('#map').isHidden()); assert.match((await p.locator('[data-id=tab-deeds]').getAttribute('class'))!, /on/);
  await p.click('[data-id=tab-board]'); await idle(board); await p.setViewportSize({ width: 750, height: 390 }); await p.waitForTimeout(1500); await p.screenshot({ path: 'test-results/phone-turned.png' }); const seen = await board().evaluate(() => { const bd = (window as any).game.board(), v = bd.pieces[(window as any).game.state().game.turn].position.clone().project(bd.camera); return Math.max(Math.abs(v.x), Math.abs(v.y)); }); assert.ok(seen < 1, `whoever is moving is in view (${seen})`); await c.close();
});
test('a finger moves the board, two zoom, and a press on a space shows its deed', async () => {
  const { p, c, board } = await phone('PHNL', 390, 750); await p.click('[data-id=tab-board]'); await idle(board); await p.waitForTimeout(1500); const cdp = await c.newCDPSession(p), touch = (type: string, ...at: [number, number][]) => cdp.send('Input.dispatchTouchEvent', { type: type as 'touchStart', touchPoints: at.map(([x, y], id) => ({ x, y, id })) });
  const turn = () => board().evaluate(() => (window as any).game.board().turn) as Promise<{ x: number; z: number; far: number; around: number }>;
  await touch('touchStart', [200, 400]); for (let k = 1; k < 8; k++) await touch('touchMove', [200 - k * 12, 400 - k * 12]); await touch('touchEnd'); const a = await turn(); assert.ok(a.x > 0.5 && a.z > 0.5 && a.around === 0, JSON.stringify(a));
  await touch('touchStart', [150, 400], [250, 400]); for (let k = 1; k < 8; k++) await touch('touchMove', [150 - k * 8, 400], [250 + k * 8, 400]); await touch('touchEnd'); assert.ok((await turn()).far < 0.8);
  await board().click('#whole'); await p.waitForTimeout(1500); const at = await board().evaluate(() => { const bd = (window as any).game.board(), a = bd.look.area(39), v = bd.dice[0].position.clone().set(a.x, a.y, a.z).project(bd.camera); return [((v.x + 1) / 2) * innerWidth, ((1 - v.y) / 2) * innerHeight]; });
  await p.touchscreen.tap(at[0], at[1]); await until('the deed', async () => board().locator('#info .deed').isVisible(), 3000); await p.screenshot({ path: 'test-results/phone-deed.png' }); await board().click('#info .deed'); await until('it goes away', async () => !(await board().locator('#info .deed').count()), 3000); await c.close();
});
for (const [design, code] of [['manchester', 'PHNR'], ['manchester-blender', 'PHNZ']]) test(`${design} moves on a phone while the board is open, and rests while it is put away`, async () => {
  const { p, c, board } = await phone(code, 390, 750, 4, design); await p.click('[data-id=tab-board]'); await idle(board); await p.waitForTimeout(1500); await p.screenshot({ path: `test-results/phone-${design}.png` });
  const f = board(), drawn = async () => { const n = 'window.game.board().gl.info.render.frame', a = await f.evaluate(n) as number; await p.waitForTimeout(1000); return (await f.evaluate(n) as number) - a; }; assert.ok(await drawn() > 5, 'it moves');
  await p.click('[data-id=tab-play]'); await p.waitForTimeout(1000); assert.equal(await drawn(), 0, 'nothing is drawn where nobody looks'); await p.click('[data-id=tab-board]'); await p.waitForTimeout(500); assert.ok(await drawn() > 5, 'and it goes on'); await c.close();
});
test('the menu is short, and nothing went wrong on any page', async () => {
  const { p, c } = await phone('PHNM', 390, 750); await p.click('#panel [data-x=menu]'); assert.ok(await p.locator('#sheet button').count() <= 5); await p.screenshot({ path: 'test-results/phone-menu.png' }); await p.click('#sheet [data-x=done]'); await p.click('[data-id=roll]'); await c.close(); assert.deepEqual(errors, []);
});
