// Plays real games in a real browser, on the big screen and a phone, in every design. Pictures go to test-results/.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { chromium, type Browser, type Page } from '@playwright/test';
import { late, open } from './table.ts';

const version = JSON.parse(readFileSync('package.json', 'utf8')).version, designs = ['classic', 'manchester', 'manchester-blender', 'pond'];
let b: Browser, t: Awaited<ReturnType<typeof open>>; const errors: string[] = [];
const watch = (p: Page) => { p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); }); return p; };
type Game = { state(): any; info(): any; idle(): boolean; board(): any };
const peek = <T>(p: Page, fn: (g: Game) => T) => p.evaluate(`(${fn})(window.game)`) as Promise<T>;
before(async () => { mkdirSync('test-results', { recursive: true }); t = await open('dist-test/public', version, { think: 20, cap: 400 }); b = await chromium.launch({ channel: process.env.BROWSER_CHANNEL ?? 'msedge', args: ['--enable-gpu', '--ignore-gpu-blocklist'] }); });
after(async () => { await b?.close(); await t?.close(); });

for (const design of designs) {
  test(`${design}: a phone and three computer players start a game and play it`, async () => {
    errors.length = 0; const tv = watch(await b.newPage({ viewport: { width: 1920, height: 1080 } })), c = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }), phone = watch(await c.newPage());
    await tv.goto(t.url); await tv.click('[data-m=host]'); await tv.waitForSelector('[data-k=easy]'); if (design !== 'classic') await tv.click(`[data-k=d-${design}]`); await tv.waitForFunction(d => (window as any).game.state()?.design === d, design);
    const code = await peek(tv, g => g.state().code); await phone.goto(`${t.url}/join/${code}`); await phone.fill('#name', 'Ann'); await phone.click('#join form button'); await phone.waitForSelector('#lobby .seats');
    for (const k of ['easy', 'steady', 'sharp']) await tv.click(`[data-k=${k}]`); await tv.click('[data-k=on]:not(:disabled)'); await tv.click('[data-k=go]:not(:disabled)'); await phone.waitForSelector('#panel:not([hidden])');
    let pressed = 0;
    for (const end = Date.now() + 60000; (await peek(tv, g => g.state()?.moves ?? 0)) < 70 && Date.now() < end;) {
      const x = phone.locator('#panel:not(.busy) .body .acts:not(.stay) button:not(:disabled):not([data-id=call]):not(.warn)').first();
      if (await x.isVisible().catch(() => false)) await x.click({ timeout: 700 }).then(() => pressed++, () => {}); else await phone.waitForTimeout(40);
    }
    assert.ok((await peek(tv, g => g.state().moves)) >= 70, 'the game moved on'); assert.ok(pressed > 5, `the phone played (${pressed} presses)`);
    await tv.screenshot({ path: `test-results/${design}-playing.png` }); await phone.screenshot({ path: `test-results/${design}-phone.png` });
    assert.deepEqual(errors, []); await tv.close(); await c.close();
  });
  test(`${design}: a crowded late game is cheap to draw, and fits small windows`, async () => {
    errors.length = 0; const code = { classic: 'LTCX', manchester: 'LTMX', 'manchester-blender': 'LTMB', pond: 'LTPX' }[design]!, g = await t.setUp(code, design, Array.from({ length: 8 }, (_, i) => ({ kind: i ? 'bot' : 'screen' })), s => { late(s); s.phase = { k: 'manage' }; });
    for (const [w, h] of [[1920, 1080], [1280, 720], [820, 1180]]) {
      const p = watch(await b.newPage({ viewport: { width: w, height: h } })); await p.addInitScript(x => localStorage.setItem('di-table', x), g.screen); await p.goto(t.url); await p.waitForSelector('#local [data-id=end]'); await p.waitForFunction(() => (window as any).game.idle() && (window as any).game.info()?.calls > 0);
      const i = await peek(p, x => x.info()); assert.ok(i.calls < (design === 'pond' ? 100 : 170), `${i.calls} draw calls`);
      const box = (await p.locator('#local [data-id=end]').boundingBox())!; assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.width <= w && box.y + box.height <= h, 'the button is on the screen');
      await p.waitForTimeout(700); await p.screenshot({ path: `test-results/${design}-late-${w}.png` }); await p.close();
    }
    assert.deepEqual(errors, []);
  });
}
test('changing the design in the middle of a game changes nothing in the game', async () => {
  const g = await t.setUp('SWCH', 'classic', [{ kind: 'screen' }, { kind: 'bot' }], s => { late(s); s.phase = { k: 'manage' }; }), p = watch(await b.newPage({ viewport: { width: 1280, height: 720 } }));
  await p.addInitScript(x => localStorage.setItem('di-table', x), g.screen); await p.goto(t.url); await p.waitForSelector('#local [data-id=end]'); const was = await peek(p, x => JSON.stringify(x.state().game));
  await p.evaluate(`document.body.insertAdjacentHTML('beforeend', '<button id=zz data-c=\\'{"c":"design","id":"pond"}\\'></button>'); document.getElementById('zz').click()`);
  await p.waitForFunction(() => (window as any).game.state().design === 'pond' && document.title === 'Frog Tycoon' && (window as any).game.idle()); assert.equal(await peek(p, x => JSON.stringify(x.state().game)), was);
  await p.click('#local [data-id=end]'); await p.waitForFunction(() => (window as any).game.state().moves > 0); await p.close();
});
for (const look of ['3d', '2d']) test(`the dice always come to rest showing the numbers the engine chose, in ${look}`, async () => {
  const g = await t.setUp(look === '3d' ? 'DCEX' : 'DCEY', 'classic', [{ kind: 'screen' }, { kind: 'bot' }], () => {}), p = watch(await b.newPage({ viewport: { width: 1280, height: 720 } }));
  await p.addInitScript(([x, l]) => { localStorage.setItem('di-table', x); if (l === '2d') localStorage.setItem('di-look', l); }, [g.screen, look]); await p.goto(t.url); await p.waitForSelector('#local [data-id=roll]'); assert.equal(await p.evaluate(() => document.body.classList.contains('solid')), look === '3d');
  const wrong = await p.evaluate(async () => {
    const board = (window as any).game.board(), bad: string[] = []; board.speed = 60;
    for (let k = 0; k < 36; k++) {
      const want = [1 + (k % 6), 1 + Math.floor(k / 6)]; await board.roll(k % 2, want, k);
      board.dice.forEach((d: any, i: number) => { d.updateMatrixWorld(true); const m = d.children[0], ups = board.look.dice.faces.map((f: any) => f.clone().applyQuaternion(m.quaternion).applyQuaternion(d.quaternion).y), top = ups.indexOf(Math.max(...ups)) + 1; if (top !== want[i] || Math.max(...ups) < 0.99) bad.push(`${want[i]} showed ${top}`); });
    }
    return bad;
  });
  assert.deepEqual(wrong, []); await p.close();
});
