// Choosing who to be: on a phone, on the big screen, and the line-up of everyone who has joined.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { chromium, type Browser, type Page } from '@playwright/test';
import { open } from './table.ts';

const version = JSON.parse(readFileSync('package.json', 'utf8')).version, errors: string[] = [];
let b: Browser, t: Awaited<ReturnType<typeof open>>;
before(async () => { t = await open('dist-test/public', version, { think: 50 }); b = await chromium.launch({ channel: process.env.BROWSER_CHANNEL ?? 'msedge', args: ['--enable-gpu', '--ignore-gpu-blocklist'] }); });
after(async () => { await b?.close(); await t?.close(); });
const hear = (p: Page) => { p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); }); return p; };
const until = async (what: string, ok: () => Promise<unknown>, ms = 15000) => { const end = Date.now() + ms; while (!(await ok().catch(() => false))) { if (Date.now() > end) assert.fail(`${what} (waited ${ms} ms)`); await new Promise(r => setTimeout(r, 50)); } };
const state = (p: Page) => p.evaluate('window.game.state()') as Promise<any>;

test('friends choose their characters, race for a piece, and stand in the line-up', async () => {
  const hc = await b.newContext({ viewport: { width: 1440, height: 900 } }), tv = hear(await hc.newPage()); await tv.goto(t.url); await tv.click('[data-m=host]'); await tv.waitForSelector('[data-k=on]'); assert.equal(await tv.locator('#lobby.lined').count(), 0, 'joining comes first, without a line-up'); const { code } = await state(tv);
  const phone = async (name: string) => { const c = await b.newContext({ viewport: { width: 390, height: 844 }, screen: { width: 390, height: 844 }, hasTouch: true, isMobile: true }), p = hear(await c.newPage()); await p.goto(`${t.url}/join/${code}`); await p.fill('#name', name); await p.click('#join form button'); await p.waitForSelector('#lobby .seats'); assert.ok(await p.locator('#pick').isHidden()); return p; };
  const ann = await phone('Ann'), ben = await phone('Ben'); await tv.waitForTimeout(400); await tv.screenshot({ path: 'test-results/cast-joining.png' }); await ann.screenshot({ path: 'test-results/cast-joined-phone.png' });
  await tv.click('[data-k=on]'); await tv.waitForSelector('#lobby.lined'); await ann.waitForSelector('#pick.deep'); await ben.waitForSelector('#pick.deep'); assert.equal(await ann.locator('#pick h2').innerText(), 'Reggie Handbrake'); await ann.waitForTimeout(700); await ann.screenshot({ path: 'test-results/cast-phone.png' });
  // Ben takes the piece Ann was only handed, and Ann gets his.
  await ben.click('#pick [data-p="0"]'); await ben.click('#pick [data-p=lock]'); await until('they swap', async () => (await state(tv)).seats.map((s: any) => s.token).join() === '1,0'); await until('Ann is the boat', async () => (await ann.locator('#pick h2').innerText()) === 'Captain Offshore');
  await ann.click('#pick [data-p=prev]'); assert.match(await ann.locator('.stamp').innerText(), /taken/i); assert.ok(await ann.locator('[data-p=lock]').isDisabled()); await ann.waitForTimeout(600); await ann.screenshot({ path: 'test-results/cast-taken.png' });
  // A swipe goes to the next one, a slow drag turns it, and a tap makes it do its trick.
  const at = (await ann.locator('.stand').boundingBox())!, x = at.x + at.width / 2, y = at.y + at.height / 2, name = () => ann.locator('#pick h2').innerText(), pull = async (dx: number, steps: number, ms: number) => { await ann.mouse.move(x, y); await ann.mouse.down(); for (let k = 1; k <= steps; k++) { await ann.mouse.move(x + (dx * k) / steps, y); if (ms) await ann.waitForTimeout(ms); } await ann.mouse.up(); };
  await pull(-120, 3, 0); assert.equal(await name(), 'Captain Offshore'); await pull(60, 12, 40); assert.equal(await name(), 'Captain Offshore'); await ann.mouse.click(x, y); await ann.waitForTimeout(450); await ann.screenshot({ path: 'test-results/cast-tap.png' });
  await ann.click('#pick [data-p=luck]'); await until('Ann is somebody', async () => (await state(tv)).room.settled.length === 2); await until('and knows it', async () => /You are/.test(await ann.locator('[data-p=lock]').innerText()));
  // The host goes back for one more, on the big screen this time, with the same picker. What people have chosen stays.
  await tv.waitForTimeout(700); await tv.screenshot({ path: 'test-results/cast-choosing.png' }); await tv.click('[data-k=off]'); await ann.waitForSelector('#lobby .seats'); assert.equal((await state(tv)).room.settled.length, 2);
  await tv.fill('#name', 'Sal'); await tv.click('[data-k=me]'); await until('Sal is in', async () => (await state(tv)).seats.length === 3); await tv.click('[data-k=on]'); await tv.click('[data-pick="2"]'); await tv.waitForSelector('#pick .picker.deep'); const free = await tv.locator('#pick .eight button:not(.taken)').last().getAttribute('data-p'); await tv.click(`#pick [data-p="${free}"]`); await tv.waitForTimeout(500); await tv.screenshot({ path: 'test-results/cast-picker.png' }); await tv.click('#pick [data-p=lock]'); await until('the picker closes', async () => tv.locator('#pick').isHidden()); assert.equal((await state(tv)).seats[2].token, Number(free));
  assert.match(await tv.locator('[data-k=go]').innerText(), /^Start the game$/); await tv.click('[data-k=off]'); for (let k = 0; k < 5; k++) { await tv.click('[data-k=easy]:not(:disabled), [data-k=steady]:not(:disabled)'); await until('one more', async () => (await state(tv)).seats.length === 4 + k); } await tv.screenshot({ path: 'test-results/cast-joining-eight.png' }); await tv.click('[data-k=on]'); await tv.waitForSelector('#lobby.lined'); await tv.waitForTimeout(1800); await tv.screenshot({ path: 'test-results/cast-lineup.png' });
  await tv.click('[data-k=go]'); await tv.waitForSelector('#players:not([hidden])'); await until('the picture is put away', async () => (await tv.locator('#lobby.lined').count()) === 0); await ann.waitForSelector('#panel:not([hidden])'); assert.equal(await ann.locator('#pick canvas').count(), 0); await tv.context().close();
});
test('Manchester brings its own characters, and each does something when tapped', async () => {
  const tv = hear(await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage()); await tv.goto(t.url); await tv.click('[data-m=host]'); await tv.click('[data-k=d-manchester]'); await until('the design changes', async () => (await state(tv)).design === 'manchester');
  const pc = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }), ph = hear(await pc.newPage()); await ph.goto(`${t.url}/join/${(await state(tv)).code}`); await ph.fill('#name', 'Ann'); await ph.click('#join form button'); await ph.waitForSelector('#lobby .seats');
  for (let k = 0; k < 7; k++) { await tv.click('[data-k=easy]:not(:disabled), [data-k=steady]:not(:disabled)'); await until('one more', async () => (await state(tv)).seats.length === 2 + k); } await tv.waitForTimeout(500); await tv.screenshot({ path: 'test-results/manchester-joining.png' }); await tv.click('[data-k=on]:not(:disabled)'); await tv.waitForSelector('#lobby.lined'); await ph.waitForSelector('#pick.deep'); const seen: string[] = [];
  for (let i = 0; i < 8; i++) { await ph.click(`#pick [data-p="${i}"]`); await ph.waitForTimeout(500); seen.push(await ph.locator('#pick h2').innerText()); await ph.locator('.stand').click(); await ph.waitForTimeout(430); await ph.locator('.stand').screenshot({ path: `test-results/manchester-trick-${i}.png` }); await ph.waitForTimeout(700); }
  assert.deepEqual(seen, ['Queenie Hive', 'Cornelius Brook', 'Our Kid', 'Brenda Brew', 'Barry Barm', 'The Gander', 'Wheeler Dealer', 'Vinyl Val']); await ph.screenshot({ path: 'test-results/manchester-phone.png' });
  await tv.waitForTimeout(1500); await tv.screenshot({ path: 'test-results/manchester-lineup.png' }); await pc.close(); await tv.context().close();
});
test('people pick between the two Manchesters, and only the Blender one fetches models', async () => {
  const p = hear(await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage()), models: string[] = []; p.on('request', r => { if (r.url().includes('.glb')) models.push(new URL(r.url()).pathname); });
  await p.goto(t.url); await p.click('[data-m=host]'); await p.waitForSelector('[data-k=d-manchester-blender]'); assert.equal(await p.locator('[data-k=d-manchester-blender]').innerText(), 'Manchester Blender');
  const pick = async (d: string) => { await p.click(`[data-k=d-${d}]`); await until(`${d} is picked`, async () => (await state(p)).design === d && await p.locator(`[data-k=d-${d}].on`).count() === 1); await p.waitForTimeout(1500); };
  await pick('manchester'); assert.deepEqual(models, [], 'the first Manchester stays as light as it was'); await pick('manchester-blender'); assert.ok(models.length > 0, 'the models come when they are wanted'); assert.equal(new Set(models).size, models.length, 'each once');
  const n = models.length; await pick('manchester'); assert.equal(models.length, n); await p.screenshot({ path: 'test-results/manchester-choice.png' }); await p.context().close();
});
test('nothing went wrong on any page', () => assert.deepEqual(errors, []));
