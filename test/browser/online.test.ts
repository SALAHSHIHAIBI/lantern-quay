// Friends in different places: the host's PC, a friend's PC and two phones in one game, each with a browser of its own.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { chromium, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { open } from './table.ts';

const version = JSON.parse(readFileSync('package.json', 'utf8')).version, errors: string[] = [];
let b: Browser, t: Awaited<ReturnType<typeof open>>;
before(async () => { mkdirSync('test-results', { recursive: true }); t = await open('dist-test/public', version, { think: 20, cap: 1500, away: 1500, left: 700, grace: 1000 }); b = await chromium.launch({ channel: process.env.BROWSER_CHANNEL ?? 'msedge', args: ['--enable-gpu', '--ignore-gpu-blocklist'] }); });
after(async () => { await b?.close(); await t?.close(); });
const watch = (p: Page) => { p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); }); return p; };
const pc = () => b.newContext({ viewport: { width: 1440, height: 900 } }), phone = () => b.newContext({ viewport: { width: 390, height: 844 }, screen: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
const page = async (c: BrowserContext, path: string) => { const p = watch(await c.newPage()); await p.goto(t.url + path); return p; };
const state = (p: Page) => p.evaluate('window.game.state()') as Promise<any>;
const until = async (what: string, ms: number, ok: () => Promise<unknown>) => { const end = Date.now() + ms; while (!(await ok().catch(() => false))) { if (Date.now() > end) assert.fail(`${what} (waited ${ms} ms)`); await new Promise(r => setTimeout(r, 60)); } };
/** Presses whatever is the main thing to do for whoever's turn it is. */
async function play(host: Page, all: Page[], n: number, ms = 90000) {
  await until('the board is there', 10000, async () => (await state(host)).moves >= 0); const from = (await state(host)).moves; await until(`${n} moves`, ms, async () => {
    for (const p of all) { const x = p.locator('.panel:not(.busy) .body .acts:not(.stay) button:not(:disabled):not([data-id=call]):not(.warn)').first(); if (await x.isVisible().catch(() => false)) await x.click({ timeout: 500 }).catch(() => {}); }
    return (await state(host)).moves >= from + n;
  }).catch(async e => { const v = await state(host); console.log('STUCK', v.moves - from, JSON.stringify({ phase: v.game?.phase, turn: v.game?.turn, seats: v.seats, room: v.room, wait: v.waiting })); for (const [i, p] of all.entries()) { console.log(i, (await p.locator('.panel').first().innerText().catch(() => '-')).slice(0, 300), await p.locator('.panel').first().getAttribute('class').catch(() => '')); await p.screenshot({ path: `test-results/stuck-${i}.png` }); } throw e; });
}

test('four people in four places play one game, leave, and carry on where they were', async () => {
  const hc = await pc(), fc = await pc(), a = await phone(), z = await phone();
  let host = await page(hc, '/'); await host.click('[data-m=host]'); await host.waitForSelector('[data-k=easy]'); const code = (await state(host)).code; await host.fill('#name', 'Sal'); await host.click('[data-k=me]'); await until('the host has a seat', 5000, async () => (await state(host)).seats.length === 1);
  // One link for everyone: on a computer it opens the board, on a phone the controls. The code is all it takes.
  let friend = await page(fc, `/join/${code}`); await friend.waitForURL(`**/play/${code}`); await friend.fill('#name', 'Ben'); await friend.click('[data-f=join] button'); await until('Ben is in', 5000, async () => (await state(host)).seats.length === 2); assert.ok(await host.locator('#knocks').isHidden());
  let ann = await page(a, `/join/${code}`); await ann.fill('#name', 'Ann'); await ann.click('#join form button'); await ann.waitForSelector('#lobby .seats'); await friend.waitForSelector('.seats'); assert.equal(await friend.locator('[data-k=go]').count(), 0); await friend.screenshot({ path: 'test-results/online-friend-lobby.png' });
  await host.click('#menubtn'); await host.click('[data-m=settings]'); for (let i = 0; i < 2; i++) await host.click('[data-m=pace]'); await host.click('[data-m=back]'); await host.click('[data-m=close]'); await until('the pace is set', 5000, async () => (await state(host)).room.pace === 'fast');
  await host.click('[data-k=on]'); await friend.waitForSelector('#pick:not([hidden]) .picker.deep'); await friend.screenshot({ path: 'test-results/online-friend-choosing.png' }); await host.click('[data-k=go]'); await friend.waitForSelector('#local:not([hidden])'); assert.equal((await state(friend)).you, 1);
  await play(host, [host, friend, ann], 14); await friend.screenshot({ path: 'test-results/online-friend.png' });
  // A friend on a computer has only their own controls.
  assert.equal(await friend.locator('#local .who b').innerText(), 'Ben'); assert.equal(await host.locator('#local .who b').innerText(), 'Sal');
  // Ben also uses his phone, with the six numbers. The seat works on both.
  await friend.click('#menubtn'); await friend.click('[data-m=share]'); const pass = (await friend.locator('.pass').innerText()).replace(/\s/g, ''); await friend.screenshot({ path: 'test-results/online-share.png' }); await friend.click('[data-m=close]');
  const bens = await page(z, `/join#${pass}`); await bens.waitForSelector('#panel:not([hidden])'); assert.equal(await bens.locator('.who b').innerText(), 'Ben'); await friend.close(); await play(host, [host, bens, ann], 6); await bens.close();
  // Ben is gone for good: the computer plays for him and the rest carry on.
  await play(host, [host, ann], 6);
  // The host pauses. Nobody can move, and everyone sees who is there.
  await host.click('#menubtn'); await host.click('[data-c*=pause]'); // The big screen first finishes showing the move that was under way.
  await ann.waitForSelector('#room:not([hidden])'); await until('the host sees the pause', 20000, async () => host.locator('#room').isVisible()); await ann.click('#room [data-c*=ask]'); await until('the wish shows', 5000, async () => /wants to go on/.test(await host.locator('#room').innerText())); await host.waitForTimeout(400); await host.screenshot({ path: 'test-results/online-room.png' }); await ann.screenshot({ path: 'test-results/online-room-phone.png' });
  const moves = (await state(host)).moves; await host.close(); await ann.close(); await new Promise(r => setTimeout(r, 300));
  // Later. Ben finds the game in his list, and the host sees his own table straight away.
  friend = await page(fc, '/'); await friend.waitForSelector('[data-go]'); await friend.waitForTimeout(500); await friend.screenshot({ path: 'test-results/online-start.png' }); await friend.click('[data-go]'); await friend.click('#room [data-c*=ask]');
  host = await page(hc, '/'); await host.waitForSelector('#room:not([hidden])'); assert.equal((await state(host)).moves, moves); assert.match(await host.locator('#room').innerText(), /Continue without Ann/);
  ann = await page(a, '/'); await ann.waitForSelector('#room:not([hidden])'); await host.click('#room [data-c*=resume]'); await ann.waitForSelector('#panel:not([hidden])'); await play(host, [host, friend, ann], 6);
  // Ann surrenders on her phone, and what she had is for sale again.
  await ann.click('[data-id=tab-deeds]'); await ann.click('[data-id=tab-deeds]'); await until('she may leave', 60000, async () => { if ((await state(host)).game.players[2].out) return true; for (const p of [host, friend]) await p.locator('.panel:not(.busy) .body .acts:not(.stay) button:not(:disabled):not([data-id=call]):not(.warn)').first().click({ timeout: 300 }).catch(() => {}); if (await ann.locator('[data-id=pass]').isVisible()) await ann.click('[data-id=pass]', { timeout: 300 }); if (!(await ann.locator('[data-id=tab-deeds].on').count())) await ann.click('[data-id=tab-deeds]', { timeout: 400 }); await ann.click('[data-id=leave]:not(:disabled)', { timeout: 400 }); await ann.click('[data-id=leave].warn', { timeout: 400 }); await new Promise(r => setTimeout(r, 200)); return (await state(host)).game.players[2].out; });
  const g = (await state(host)).game; assert.equal(Object.values(g.deeds).filter((d: any) => d.owner === 2).length, 0); await play(host, [host, friend], 4);
  // The host leaves without pausing: Ben looks after the table, and the game goes on.
  await host.close(); await until('Ben looks after it', 20000, async () => (await state(friend)).host); await play(friend, [friend], 4, 90000);
  assert.deepEqual(errors, []); for (const c of [hc, fc, a, z]) await c.close();
});
test('everybody leaves, and it goes on by itself once all are back', async () => {
  const g = await t.setUp('NLNE', 'classic', [{ name: 'Sal' }, { name: 'Ann', kind: 'phone' }], () => {}), hc = await pc(), a = await phone(); await hc.addInitScript(x => localStorage.setItem('di-table', x), g.screen); await a.addInitScript(x => localStorage.setItem('di-seat-NLNE', x), g.phone(1));
  let host = await page(hc, '/'), ann = await page(a, '/join/NLNE'); await play(host, [host, ann], 5); await host.close(); await ann.close(); await new Promise(r => setTimeout(r, 1500));
  ann = await page(a, '/join/NLNE'); await ann.waitForSelector('#room:not([hidden])'); host = await page(hc, '/'); await ann.waitForSelector('#panel:not([hidden])'); await play(host, [host, ann], 5); await hc.close(); await a.close();
});
test('the board on a phone fits, and the private link opens a seat anywhere', async () => {
  const g = await t.setUp('NLNF', 'classic', [{ name: 'Sal' }, { name: 'Ann', kind: 'phone' }], () => {}), a = await phone(), p = await page(a, `/join#s.NLNF.${'0'.repeat(32)}`); await p.waitForSelector('#join:not([hidden])');
  const c = await phone(); await c.addInitScript(x => localStorage.setItem('di-seat-NLNF', x), g.phone(1)); const q = await page(c, '/play/NLNF'); await q.waitForSelector('#panel:not([hidden])'); assert.match(q.url(), /join\/NLNF$/, 'an old link to the board opens the controls, with the board one tab away'); await q.click('[data-id=tab-board]'); await q.frameLocator('iframe').locator('#players:not([hidden])').waitFor(); await q.waitForTimeout(1500); await q.screenshot({ path: 'test-results/online-phone-board.png' }); await a.close(); await c.close();
});
