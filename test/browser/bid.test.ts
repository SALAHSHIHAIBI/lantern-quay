// An auction on phones and on the big screen: who is still in, and leaving it for good.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { chromium, type Browser, type Page } from '@playwright/test';
import { open } from './table.ts';

const errors: string[] = []; let b: Browser, t: Awaited<ReturnType<typeof open>>;
before(async () => { t = await open('dist-test/public', (await import('../../package.json', { with: { type: 'json' } })).default.version, { think: 50 }); b = await chromium.launch({ channel: process.env.BROWSER_CHANNEL ?? 'msedge', args: ['--enable-gpu', '--ignore-gpu-blocklist'] }); });
after(async () => { await b?.close(); await t?.close(); });
const until = async (what: string, f: () => Promise<unknown>, ms = 20000) => { const end = Date.now() + ms; while (!(await f().catch(() => false))) { if (Date.now() > end) assert.fail(`${what} (waited ${ms} ms)`); await new Promise(r => setTimeout(r, 50)); } };
const hear = (p: Page) => { p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); }); return p; };
const says = (p: Page, i: number) => p.locator('.bidders li').nth(i).locator('small').innerText();

for (const [code, w, h, n] of [['BDSA', 320, 568, 4], ['BDSB', 390, 750, 4], ['BDSC', 430, 860, 8], ['BDSD', 740, 340, 4]] as const) test(`everybody sees who is still in, and one leaves early, on phones of ${w} by ${h} with ${n} players`, async () => {
  const names = ['Ann', 'Ben', 'Cas', 'Dee', 'Eve', 'Flo', 'Gus', 'Hal'].slice(0, n), g = await t.setUp(code, 'classic', names.map(name => ({ name, kind: 'phone' as const })), s => { s.phase = { k: 'auction', lot: 'deed', space: 39, bid: 0, leader: -1, act: 1, passed: [], who: names.map((_, i) => i) }; });
  const big = await b.newContext({ viewport: { width: 1440, height: 900 } }), tv = hear(await big.newPage()); await tv.addInitScript(x => localStorage.setItem('di-table', x), g.screen); await tv.goto(t.url); await until('the table', () => tv.evaluate('window.game?.info()?.calls > 0 && window.game.idle()'));
  const ph: Page[] = [], small = await Promise.all([0, 1, 2].map(async i => { const c = await b.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true }), p = hear(await c.newPage()); await p.addInitScript(([k, v]) => localStorage.setItem(k, v), [`di-seat-${code}`, g.phone(i)]); await p.goto(`${t.url}/join/${code}`); await p.waitForSelector('.bidders'); ph[i] = p; return c; }));
  const look = (p: Page, x: string) => p.screenshot({ path: `test-results/bid-${w}-${x}.png` }), free = (p: Page) => until('the phone is free', async () => !(await p.locator('#panel.busy').count())); await look(ph[1], 'mine'); await look(ph[2], 'waiting');
  const leave = (await ph[1].locator('[data-id=leave-bid]').boundingBox())!, nav = (await ph[1].locator('nav').boundingBox())!; if (h > 500) assert.ok(leave.y + leave.height <= nav.y, 'every choice is in view'); assert.equal(await ph[1].evaluate('document.documentElement.scrollWidth - innerWidth'), 0);
  // Not her go, and she has seen enough.
  await ph[2].click('[data-id=leave-bid]'); await until('she is out', async () => /Out/.test(await says(ph[0], 2)) && /Out/.test(await says(ph[1], 2)) && /Out/.test(await says(ph[2], 2))); assert.equal(await ph[2].locator('[data-id=leave-bid]').count(), 0); await until('the big screen says so', async () => /Out/.test(await tv.locator('#players > div').nth(2).innerText()) && /Choosing/.test(await tv.locator('#players > div').nth(1).innerText()));
  await free(ph[1]); await ph[1].click('[data-id=bid]'); await until('he leads', async () => /Leads with £10/.test(await says(ph[0], 1))); await until('it goes on', async () => /Choosing/.test(await tv.locator('#players > div').nth(3).innerText())); assert.equal(await ph[1].locator('[data-id=leave-bid]').count(), 0, 'whoever leads stays'); await look(ph[0], 'later'); if (w === 390 || n === 8) await tv.screenshot({ path: `test-results/bid-screen-${n}.png` });
  await tv.close(); for (const c of [...small, big]) await c.close();
});
test('nothing went wrong on any page', () => assert.deepEqual(errors, []));
