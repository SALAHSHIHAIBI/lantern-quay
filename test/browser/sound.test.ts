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
  assert.equal(await page.locator('[data-p=music]').textContent(), 'MusicLow'); assert.ok([...files].some(f => /heist/.test(f)), 'the music starts at the table');
  const effects = page.locator('[data-p=effects]'), mute = page.locator('[data-m=mute]');
  assert.equal(await effects.textContent(), 'Sound effectsMedium'); await effects.click(); assert.equal(await effects.textContent(), 'Sound effectsHigh');
  assert.ok(await effects.evaluate(el => el === document.activeElement), 'a controller stays on the button it pressed');
  await mute.click(); assert.ok(await effects.isDisabled()); assert.ok(files.size > 5, 'the recordings are fetched once sound is allowed');
  await page.reload(); await page.click('#menubtn'); await page.click('[data-m=settings]');
  assert.equal(await effects.textContent(), 'Sound effectsHigh'); assert.match(await mute.textContent() ?? '', /Off/); await mute.click(); assert.ok(await effects.isEnabled());
  assert.deepEqual(errors, []); await page.close();
});
