// The board that puts itself together, and the one an angry player throws over. Both are only for show.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { chromium, type Browser, type Page } from '@playwright/test';
import { late, open } from './table.ts';

const version = JSON.parse(readFileSync('package.json', 'utf8')).version, errors: string[] = []; let b: Browser, t: Awaited<ReturnType<typeof open>>;
before(async () => { t = await open('dist-test/public', version, { think: 50 }); b = await chromium.launch({ channel: process.env.BROWSER_CHANNEL ?? 'msedge', args: ['--enable-gpu', '--ignore-gpu-blocklist'] }); });
after(async () => { await b?.close(); await t?.close(); });
const until = async (p: Page, what: string, ms = 45000) => { const end = Date.now() + ms; while (!(await p.evaluate(what).catch(() => false))) { if (Date.now() > end) assert.fail(`${what} (waited ${ms} ms)`); await new Promise(r => setTimeout(r, 30)); } };
const watched = (p: Page) => { p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); }); return p; };
/** Where every single thing on the table is. */
const places = (p: Page) => p.evaluate(() => { const bd = (window as any).game.board(), a = bd.look.apart, round = (l: ArrayLike<number>) => Array.from(l, x => +x.toFixed(4)), of = (o: any) => { o.updateMatrix(); return round(o.matrix.elements); }; return JSON.stringify([a.board, ...a.riders, ...bd.pieces, ...bd.dice, bd.markers, bd.shades].map(of).concat([bd.houses, bd.hotels].map((x: any) => round(x.instanceMatrix.array.slice(0, x.count * 16)))).concat([[bd.here, bd.there, bd.veil, bd.glow].map((o: any) => +o.visible)])); });
const high = 'window.game.board().look.apart.board.position.y';
async function table(code: string, design: string, motion: 'reduce' | 'no-preference' = 'no-preference') {
  const g = await t.setUp(code, design, [{ kind: 'screen' }, { kind: 'phone', name: 'Ann' }, { kind: 'bot' }], s => { late(s); s.phase = { k: 'manage' }; }), c = await b.newContext({ viewport: { width: 1280, height: 720 }, reducedMotion: motion }), tv = watched(await c.newPage());
  await tv.addInitScript(x => localStorage.setItem('di-table', x), g.screen); await tv.goto(t.url); await tv.waitForSelector('#local [data-id=end]'); await until(tv, 'window.game.info()?.calls > 0 && window.game.idle()');
  const d = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }), phone = watched(await d.newPage()); await phone.addInitScript(([k, v]) => { localStorage.setItem(k, v); }, [`di-seat-${code}`, g.phone(1)]); await phone.goto(`${t.url}/join/${code}`); await phone.waitForSelector('#panel:not([hidden]) nav');
  return { tv, phone, end: async () => { await c.close(); await d.close(); } };
}

test('a player flips the board from their phone three times, it all lands where it was, and the game has not changed', async () => {
  const { tv, phone, end } = await table('FLPA', 'manchester-blender'), game = () => tv.evaluate('JSON.stringify([window.game.state().game, window.game.state().moves])'); await tv.waitForTimeout(1500);
  const was = await places(tv), state = await game(), button = phone.locator('[data-id=flip]'); await phone.screenshot({ path: 'test-results/flip-phone.png' });
  for (let k = 1; k <= 3; k++) {
    await button.click(); await until(tv, `${high} > 3`, 8000); if (k === 1) await tv.screenshot({ path: 'test-results/flip-up.png' }); await until(tv, 'window.game.idle()', 12000); assert.equal(await places(tv), was, `time ${k}`); assert.equal(await game(), state);
    assert.match(await button.innerText(), new RegExp(`${3 - k} left`)); await tv.waitForTimeout(600);
  }
  assert.ok(await button.isDisabled(), 'three is enough'); assert.deepEqual(await tv.evaluate('window.game.state().room.flips'), [0, 3, 0]);
  // The other player still has all of theirs, and skipping it lands everything at once.
  await tv.click('#local [data-id=flip]'); await until(tv, `${high} > 3`, 8000); await tv.click('#skip'); await until(tv, 'window.game.idle()', 1500); assert.equal(await places(tv), was); assert.equal(await game(), state);
  await tv.click('#local [data-id=end]'); await until(tv, 'window.game.state().moves > 0'); await end();
});
test('with less motion the board only jumps, and the other designs have no such button', async () => {
  const { tv, phone, end } = await table('FLPB', 'manchester-blender', 'reduce'), was = await places(tv); await phone.click('[data-id=flip]'); await until(tv, `${high} > 0.1`, 8000); let top = 0; while (!(await tv.evaluate('window.game.idle()'))) top = Math.max(top, (await tv.evaluate(high)) as number); assert.ok(top < 0.6, `${top}`); assert.equal(await places(tv), was); await end();
  for (const [code, design] of [['FLPC', 'manchester'], ['FLPD', 'classic']]) { const x = await table(code, design); assert.equal(await x.tv.locator('[data-id=flip]').count() + await x.phone.locator('[data-id=flip]').count(), 0); await x.end(); }
});
test('the city puts itself together when a game starts and starts again, but not when the page is opened again', async () => {
  const c = await b.newContext({ viewport: { width: 1280, height: 720 }, reducedMotion: 'no-preference' }), p = watched(await c.newPage()); await p.goto(t.url); await p.click('[data-m=host]'); await p.waitForSelector('[data-k=easy]'); await p.click('[data-k=d-manchester-blender]'); await until(p, 'window.game.state()?.design === "manchester-blender"');
  await p.click('[data-k=easy]'); await p.click('[data-k=steady]'); await p.click('[data-k=on]:not(:disabled)'); await p.click('[data-k=go]:not(:disabled)'); await until(p, `${high} > 1`, 20000); await until(p, `${high} === 0`, 9000); await p.waitForTimeout(1500); await p.screenshot({ path: 'test-results/flip-opening.png' }); assert.equal(await p.evaluate('window.game.idle()'), false);
  await p.click('#skip'); await until(p, 'window.game.state().moves > 0', 15000); await p.reload(); await p.waitForSelector('#players:not([hidden])'); let up = false; for (let k = 0; k < 30; k++) { up ||= ((await p.evaluate(`window.game.board() ? ${high} : 0`).catch(() => 0)) as number) > 0; await p.waitForTimeout(50); } assert.equal(up, false);
  await p.evaluate(`document.body.insertAdjacentHTML('beforeend', '<button id=zz data-c=\\'{"c":"restart"}\\'></button>'); document.getElementById('zz').click()`); await until(p, `${high} > 1`, 20000); await c.close();
});
test('nothing went wrong on any page', () => assert.deepEqual(errors, []));
