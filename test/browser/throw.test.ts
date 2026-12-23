// Dice thrown by hand: a finger on a phone, a mouse on the board and in the panel, and a controller's stick.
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
const until = async (what: string, p: Page, js: string, ms = 20000) => { const end = Date.now() + ms; while (!(await p.evaluate(js).catch(() => false))) { if (Date.now() > end) assert.fail(`${what} (waited ${ms} ms)`); await new Promise(r => setTimeout(r, 40)); } };
async function screen(code: string, seats: object[], init: Record<string, string> = {}, design = 'classic') {
  const g = await t.setUp(code, design, seats, () => {}), c = await b.newContext({ viewport: { width: 1440, height: 900 } }), p = hear(await c.newPage()); await p.addInitScript((x: Record<string, string>) => { for (const k in x) localStorage.setItem(k, x[k]); (window as any).heard = []; }, { 'di-table': g.screen, ...init });
  await p.goto(t.url); await until('the board', p, 'window.game.info()?.calls > 0 && window.game.idle()'); await p.evaluate('{ const bd = window.game.board(), was = bd.roll.bind(bd); bd.roll = (p, w, s, h) => { window.thrown = h; const at = bd.dice[0].position; window.path = []; const id = setInterval(() => window.path.push([at.x, at.y, at.z]), 30); return was(p, w, s, h).finally(() => clearInterval(id)); }; }'); return { p, c, g };
}
const height = (p: Page) => p.evaluate('window.game.board().dice[0].position.y') as Promise<number>;

test('a finger on a phone: the dice shake on the big screen and fly the way they were flicked', async () => {
  const { p, c, g } = await screen('THWA', [{ name: 'Ann', kind: 'phone' }, { kind: 'bot' }]), pc = await b.newContext({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true }), ph = hear(await pc.newPage()); await ph.addInitScript(x => localStorage.setItem('di-seat-THWA', x), g.phone(0)); await ph.goto(`${t.url}/join/THWA`);
  await ph.waitForSelector('.cup'); await ph.waitForTimeout(600); await ph.screenshot({ path: 'test-results/throw-phone.png' }); const rest = await height(p), at = (await ph.locator('.cup').boundingBox())!, x = at.x + at.width / 2, y = at.y + at.height / 2, cdp = await pc.newCDPSession(ph), touch = (type: string, X = 0, Y = 0) => cdp.send('Input.dispatchTouchEvent', { type: type as 'touchStart', touchPoints: type === 'touchEnd' ? [] : [{ x: X, y: Y }] });
  await touch('touchStart', x, y); for (let k = 0; k < 40; k++) { await touch('touchMove', x + 45 * Math.sin(k / 2), y - 40 * Math.cos(k / 2)); await ph.waitForTimeout(12); if (k === 30) { assert.ok(await height(p) > rest + 0.8, 'the dice are in the hand'); await ph.screenshot({ path: 'test-results/throw-phone-held.png' }); await p.screenshot({ path: 'test-results/throw-held.png' }); } }
  // The dice are under the finger, wherever it goes, and the dice on the big screen go with it.
  const over = async (X: number, Y: number) => { await touch('touchMove', X, Y); await ph.waitForTimeout(500); return { two: await ph.locator('.loose .die').evaluateAll(l => l.map(e => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })), far: await p.evaluate('window.game.board().dice[0].position.x') as number }; };
  const low = await over(110, 660), high = await over(290, 200); await ph.screenshot({ path: 'test-results/throw-phone-high.png' }); for (const [q, X, Y] of [[low, 110, 660], [high, 290, 200]] as const) { assert.equal(q.two.length, 2); for (const d of q.two) assert.ok(Math.abs(d[0] - X) < 110 && d[1] < Y && d[1] > Y - 150, JSON.stringify([q, X, Y])); }
  assert.ok(high.far > low.far + 1.5, `the hand on the big screen moved too: ${low.far} to ${high.far}`); assert.equal(await ph.locator('.cup.empty').count(), 1); await touch('touchMove', x, y); await ph.waitForTimeout(200); for (let k = 0; k < 20; k++) { await touch('touchMove', x + 45 * Math.sin(k / 2), y - 40 * Math.cos(k / 2)); await ph.waitForTimeout(12); }
  for (let k = 1; k <= 6; k++) await touch('touchMove', x + k * 32, y - k * 32); await touch('touchEnd'); await ph.waitForTimeout(90); await ph.screenshot({ path: 'test-results/throw-phone-gone.png' }); await until('the dice have left the phone', ph, "!document.querySelector('.loose')", 1500);
  await until('the throw', p, '!!window.thrown', 6000); const how = await p.evaluate('window.thrown') as { speed: number; turn: number; spin: number }; assert.ok(how.speed > 40 && how.turn > 15 && how.turn < 75 && how.spin > 20, JSON.stringify(how));
  await until('one move', p, 'window.game.state().moves === 1 && window.game.idle()'); const path = await p.evaluate('window.path') as number[][]; const from = path.reduce((a, q) => (q[0] < a[0] ? q : a)), end = path.at(-1)!; assert.ok(from[0] < end[0] - 1 && from[2] > end[2] + 1, 'from the bottom left towards the top right'); await c.close(); await pc.close();
});
for (const look of ['3d', '2d']) test(`a mouse picks the dice up from the board and throws them, in ${look}`, async () => {
  const { p, c } = await screen(look === '3d' ? 'THWB' : 'THWC', [{ kind: 'screen' }, { kind: 'bot' }], look === '2d' ? { 'di-look': '2d' } : {}); await p.waitForSelector('#local .cup'); await p.waitForTimeout(1500);
  const at = await p.evaluate('{ const bd = window.game.board(), v = bd.dice[0].position.clone().project(bd.camera); ({ x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight }) }') as { x: number; y: number }, rest = await height(p);
  await p.mouse.move(at.x, at.y); await p.mouse.down(); await p.mouse.move(at.x + 30, at.y - 10); await p.waitForTimeout(500); assert.ok(await height(p) > rest + 0.8, 'picked up'); await p.mouse.move(at.x - 260, at.y - 5, { steps: 4 }); await p.mouse.up();
  await until('the throw', p, '!!window.thrown', 6000); const how = await p.evaluate('window.thrown') as { turn: number }; assert.ok(how.turn < -60 && how.turn > -120, JSON.stringify(how)); await p.waitForTimeout(700); await p.screenshot({ path: `test-results/throw-mouse-${look}.png` });
  await until('one move', p, 'window.game.state().moves === 1 && window.game.idle()'); assert.equal(await p.locator('#info .deed').count(), 0); await c.close();
});
test('a controller: flick the right stick and let go', async () => {
  const { p, c } = await screen('THWD', [{ kind: 'screen', name: 'Sal', pad: 0 }, { kind: 'bot' }]); await p.waitForSelector('#local .cup'); assert.match(await p.locator('.cup').innerText(), /stick/);
  await p.evaluate(`{ window.axes = [0, 0, 0, 0]; navigator.getGamepads = () => [{ index: 0, buttons: [], axes: window.axes }]; }`); await p.waitForTimeout(150);
  await p.evaluate(`(async () => { const next = () => new Promise(r => requestAnimationFrame(r)); for (const [x, y] of [[0, -.4], [0, -.8], [0, -1], [0, -1], [0, -.4], [0, 0]]) { window.axes = [0, 0, x, y]; await next(); await next(); } })()`);
  await until('the throw', p, '!!window.thrown', 6000); const how = await p.evaluate('window.thrown') as { turn: number; speed: number }; assert.ok(Math.abs(how.turn) < 10 && how.speed > 10, JSON.stringify(how)); await until('one move', p, 'window.game.state().moves === 1'); await c.close();
});
for (const design of ['classic', 'manchester']) test(`hand-thrown dice always stop on the right numbers, whichever way and however hard, in ${design}`, async () => {
  const { p, c } = await screen(design === 'classic' ? 'THWE' : 'THWM', [{ kind: 'screen' }, { kind: 'bot' }], {}, design);
  const wrong = await p.evaluate(async () => {
    const board = (window as any).game.board(), bad: string[] = []; board.speed = 60;
    for (let k = 0; k < 48; k++) {
      const want = [1 + (k % 6), 1 + ((k * 5) % 6 + Math.floor(k / 6)) % 6], how = { speed: (k % 4) * 33, turn: (k % 12) * 30 - 180, spin: ((k % 5) - 2) * 50, held: 500 }; await board.roll(0, want, k * 77, how);
      const f = board.look.felt; board.dice.forEach((d: any, i: number) => { const m = d.children[0], ups = board.look.dice.faces.map((x: any) => x.clone().applyQuaternion(m.quaternion).applyQuaternion(d.quaternion).y), top = ups.indexOf(Math.max(...ups)) + 1, q = d.position; if (top !== want[i] || Math.max(...ups) < 0.99 || Math.abs(q.x - f.x) > f.w / 2 || Math.abs(q.z - f.z) > f.d / 2) bad.push(`${JSON.stringify(how)} ${want[i]} showed ${top}`); });
    }
    return bad;
  });
  assert.deepEqual(wrong, []); await c.close();
});
test('nothing went wrong on any page', () => assert.deepEqual(errors, []));
