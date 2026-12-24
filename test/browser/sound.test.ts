// The sound settings: each part has its own volume, one button mutes everything, and a reload keeps both.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { chromium, type Browser } from '@playwright/test';
import { open } from './table.ts';

const version = JSON.parse(readFileSync('package.json', 'utf8')).version;
let browser: Browser, table: Awaited<ReturnType<typeof open>>;
before(async () => { browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL ?? 'msedge' }); table = await open('dist-test/public', version); });
after(async () => { await browser.close(); await table.close(); });

test('volumes and mute are chosen in the menu, and remembered', async () => {
  const page = await browser.newPage(), errors: string[] = [], files = new Set<string>();
  page.on('pageerror', e => errors.push(e.message)); page.on('response', r => { if (r.url().endsWith('.mp3')) { files.add(r.url()); assert.equal(r.status(), 200); assert.equal(r.headers()['content-type'], 'audio/mpeg'); } });
  await page.goto(table.url); await page.click('[data-m=host]'); await page.click('#menubtn'); await page.click('[data-m=settings]');
  assert.equal(await page.locator('[data-p=music]').textContent(), 'MusicLow'); const songs = () => [...files].filter(f => /lofi|heist|eye|countdown/.test(f)); assert.equal(songs().length, 1, 'only the song that plays is fetched'); assert.match(songs()[0], /heist/); assert.equal(await page.locator('[data-m=music]').textContent(), 'SongAll in turn');
  await page.click('[data-m=music]'); assert.equal(await page.locator('.credits a').count(), 8); await page.click('[data-song=Lo-fi]'); assert.ok(await page.locator('[data-song=Lo-fi]').evaluate(el => el === document.activeElement && el.ariaPressed === 'true'));
  await page.waitForTimeout(500); assert.equal(songs().length, 2); assert.match(songs()[1], /lofi/); await page.click('[data-m=back]'); assert.equal(await page.locator('[data-m=music]').textContent(), 'SongLo-fi');
  const adults = page.locator('[data-m=adults]'); assert.equal(await adults.textContent(), 'Adults onlyOff'); await adults.click(); await page.click('[data-m=back]'); assert.equal(await adults.textContent(), 'Adults onlyOff', 'asking is not turning on'); await adults.click(); await page.click('[data-m=swear]'); assert.equal(await adults.textContent(), 'Adults onlyOn');
  const effects = page.locator('[data-p=effects]'), mute = page.locator('[data-m=mute]');
  assert.equal(await effects.textContent(), 'Sound effectsMedium'); await effects.click(); assert.equal(await effects.textContent(), 'Sound effectsHigh');
  assert.ok(await effects.evaluate(el => el === document.activeElement), 'a controller stays on the button it pressed');
  await mute.click(); assert.ok(await effects.isDisabled()); assert.ok(files.size > 5, 'the recordings are fetched once sound is allowed');
  await page.reload(); await page.click('#menubtn'); await page.click('[data-m=settings]'); assert.equal(await page.locator('[data-m=music]').textContent(), 'SongLo-fi');
  assert.equal(await adults.textContent(), 'Adults onlyOn', 'remembered'); await adults.click(); assert.equal(await adults.textContent(), 'Adults onlyOff');
  assert.equal(await effects.textContent(), 'Sound effectsHigh'); assert.match(await mute.textContent() ?? '', /Off/); await mute.click(); assert.ok(await effects.isEnabled());
  await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (localStorage[k] === 'Lo-fi') localStorage[k] = 'Sans Souci'; }); await page.reload(); await page.click('#menubtn'); await page.click('[data-m=settings]'); assert.equal(await page.locator('[data-m=music]').textContent(), 'SongAll in turn', 'a song that is gone');
  assert.deepEqual(errors, []); await page.close();
});

for (const design of ['classic', 'manchester', 'manchester-blender']) test(`the commentators remind a slow player, speak when somebody gives up and when somebody wins, and hold nothing up, in ${design}`, async () => {
  const g = await table.setUp({ classic: 'TALK', manchester: 'TALM' }[design] ?? 'TALB', design, [{ kind: 'screen' }, { kind: 'bot' }], () => {});
  const page = await browser.newPage(), errors: string[] = [], said: string[] = []; page.on('pageerror', e => errors.push(e.message)); page.on('response', r => { if (r.url().includes('/talk/')) { said.push(r.url()); assert.equal(r.status(), 200); } });
  await page.addInitScript(x => localStorage.setItem('di-table', x), g.screen); await page.goto(table.url); await page.waitForSelector('#local [data-id=roll]');
  assert.deepEqual(said, [], 'nothing has happened'); assert.match(await page.evaluate(d => import(`/designs/${d}/sounds.js`).then(m => m.default.music[0].file), design), /heist/);
  await page.mouse.click(5, 5); for (const end = Date.now() + 40000; said.length < 2; await page.waitForTimeout(200)) assert.ok(Date.now() < end, 'nobody was reminded to roll'); assert.ok((said as string[])[0].includes(`/designs/${design.replace('-blender', '') /* both Manchesters share their recordings */}/talk/`), 'he says who he means');
  await page.waitForFunction(() => (window as any).game.idle()); said.length = 0;
  await page.evaluate(`document.body.insertAdjacentHTML('beforeend', '<button id=zz style="position:fixed;inset:0 auto auto 0;z-index:99" data-c=\\'{"c":"surrender","seat":0}\\'>x</button>')`); await page.click('#zz');
  for (const end = Date.now() + 30000; said.length < 2; await page.waitForTimeout(200)) assert.ok(Date.now() < end, `${said.length} lines`);
  await page.waitForFunction(() => (window as any).game.idle(), null, { timeout: 30000 }); assert.deepEqual(errors, []); await page.close();
});

test('a reminder stops in the middle of a word when the player picks up the dice on their phone, and stays away while they hold them', async () => {
  const g = await table.setUp('NAGS', 'classic', [{ kind: 'phone', name: 'Ann' }, { kind: 'phone', name: 'Ben' }], () => {}), page = await browser.newPage();
  await page.addInitScript(x => { localStorage.setItem('di-table', x); localStorage.setItem('di-vol-music', 'off'); localStorage.setItem('di-vol-effects', 'off'); const w = window as any, P = AudioBufferSourceNode.prototype, start = P.start, stop = P.stop; w.said = []; P.start = function (...a) { const me = { over: false, cut: false }; w.said.push(me); this.addEventListener('ended', () => { me.over = true; }); w.last = [this, me]; return start.apply(this, a); }; P.stop = function (...a) { if (w.last?.[0] === this && !w.last[1].over) w.last[1].cut = true; return stop.apply(this, a); }; }, g.screen);
  await page.goto(table.url); const c = await browser.newContext({ viewport: { width: 390, height: 750 }, hasTouch: true, isMobile: true }), ph = await c.newPage(); await ph.addInitScript(x => localStorage.setItem('di-seat-NAGS', x), g.phone(0)); await ph.goto(`${table.url}/join/NAGS`); await ph.waitForSelector('.cup');
  await page.waitForFunction(() => (window as any).game?.info()?.calls > 0 && (window as any).game.idle()); await page.mouse.click(5, 5); await page.waitForFunction(() => (window as any).said.some((x: any) => !x.over), null, { timeout: 40000, polling: 50 });
  const at = (await ph.locator('.cup').boundingBox())!, cdp = await c.newCDPSession(ph), touch = (type: 'touchStart' | 'touchEnd') => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: at.x + 90, y: at.y + 90 }] });
  await touch('touchStart'); await page.waitForFunction(() => (window as any).said.at(-1).cut, null, { timeout: 1500 }); const n = await page.evaluate('said.length'); await page.waitForTimeout(17000); assert.equal(await page.evaluate('said.length'), n, 'the dice are in the hand, so nobody complains'); await touch('touchEnd');
  await page.waitForFunction(() => (window as any).game.state().moves === 1, null, { timeout: 45000 }); await c.close(); await page.close();
});
