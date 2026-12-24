// Keeps the parts apart: the engine has no words, each folder uses only what it may, and every design is complete.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { test } from 'node:test';
import { clip, type Line } from '../src/client/contract.ts';
import { problems } from '../src/client/say.ts';
import classic from '../src/designs/classic/words.ts';
import talk from '../src/designs/manchester/talk.ts';
import manchester from '../src/designs/manchester/words.ts';
import { CARDS } from '../src/engine/board.ts';
import pond from './designs/pond/words.ts';

const files = (d: string) => readdirSync(d, { recursive: true, withFileTypes: true }).filter(f => f.isFile() && f.name.endsWith('.ts')).map(f => join(f.parentPath, f.name));
const imports = (f: string) => [...readFileSync(f, 'utf8').matchAll(/(?:from|import)\s*\(?\s*'([^']+)'/g)].map(m => m[1]);
/** What each folder may use, besides itself. Packages are named in full. */
const MAY: Record<string, string[]> = {
  engine: [], table: ['engine'], server: ['table', 'engine', 'node:', 'ws', 'pg', '@electric-sql/pglite'],
  client: ['table', 'engine', 'three', '@dimforge/rapier3d-compat', 'qrcode-generator'],
  designs: ['client/contract.ts', 'client/three/parts.ts', 'client/say.ts', 'engine/board.ts', 'three', 'designs/classic/sounds.ts', 'designs/classic/talk.ts'], // Classic is always there, so others may play its recordings
};
/** A second look for a design is built on the first one. */
const LOOKS: Record<string, string> = { 'designs/manchester-blender': 'designs/manchester/' };
test('each folder uses only what it may', () => {
  const bad: string[] = [];
  for (const [folder, may] of Object.entries(MAY)) for (const f of files(join('src', folder))) for (const i of imports(f)) {
    const to = i.startsWith('.') ? relative('src', resolve(dirname(f), i)).split(sep).join('/') : i, home = folder === 'designs' ? relative('src', f).split(sep).slice(0, 2).join('/') : folder;
    if (!to.startsWith(home + '/') && !(LOOKS[home] && to.startsWith(LOOKS[home])) && !may.some(m => to === m || to.startsWith(m.endsWith(':') ? m : m + '/'))) bad.push(`${f} uses ${to}`);
  }
  assert.deepEqual(bad, []);
});
test('the engine and the table contain no currency, no names and no sentences', () => {
  for (const f of [...files('src/engine'), ...files('src/table')]) {
    const code = readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '').replace(/console\.error\(.*|throw new Error\(.*/g, '');
    assert.ok(!/[£$€](?!\{)/.test(code), `${f} has a currency sign`);
    for (const [, s] of code.matchAll(/'([^'\n]*)'/g)) assert.ok(s.includes('/') || !/\s\w+\s/.test(s) , `${f} has a sentence: ${s}`);
    for (const w of [classic, manchester, pond]) for (const n of [...w.spaces, ...w.tokens.map(t => t.name)]) if (n.length > 4) assert.ok(!code.includes(`'${n}'`), `${f} names ${n}`);
  }
});
test('every design has every name, card and message, and its cards state the amounts the engine uses', () => {
  for (const w of [classic, manchester, pond]) {
    assert.deepEqual(problems(w), []);
    CARDS.forEach((deck, d) => deck.forEach((c, i) => {
      const text = w.cards[d][i];
      for (const n of 'n' in c ? [c.n] : c.k === 'repairs' ? [c.house, c.hotel] : []) assert.ok(new RegExp(`\\b${n}\\b`).test(text), `${w.id}: "${text}" should say ${n}`);
      if (c.k === 'goto') assert.ok(text.includes(w.spaces[c.to]), `${w.id}: "${text}" should name ${w.spaces[c.to]}`);
    }));
  }
  assert.ok(![...pond.cards.flat(), ...Object.values(pond.phrases), ...Object.values(pond.errors)].join('\n').match(/£|house|hotel|jail/i), 'the second design shares no wording with the first');
});
test('Manchester sounds the same as Classic, and has its own places, cards and pieces', () => {
  const cries = (w: typeof classic) => w.tokens.map(t => JSON.stringify(t.cry)).sort(); assert.deepEqual(manchester.sounds, classic.sounds); assert.deepEqual(cries(manchester), cries(classic));
  assert.match(readFileSync('src/designs/manchester/sounds.ts', 'utf8'), /\{ \.\.\.classic, talk \}/);
  const said: Line[] = [], find = (x: unknown) => { if (x && typeof x === 'object') { if ('text' in x) said.push(x as Line); else Object.values(x).forEach(find); } }; find(talk);
  assert.equal(talk.own!.length, 8); talk.own!.forEach((o, i) => Object.values(o).flat(2).forEach(l => assert.ok(l.text.includes(manchester.tokens[i].name), `${l.text} is about the ${manchester.tokens[i].name}`)));
  assert.deepEqual(said.filter(l => new RegExp(`\\b(${classic.tokens.map(t => t.name).join('|')}|hotel|houses|lobby)\\b`, 'i').test(l.text.replace('Bucket hat', ''))).map(l => l.text), [], 'no line names something Manchester does not have');
  assert.deepEqual(said.filter(l => !existsSync(`src/designs/${l.folder ?? 'manchester'}/talk/${clip(l)}`)).map(l => l.text), []);
  assert.deepEqual(readdirSync('src/designs/manchester/talk').filter(f => f.endsWith('.mp3')).sort(), said.filter(l => !l.folder).map(clip).sort());
  const same = (a: string[], b: string[]) => a.filter(x => b.includes(x));
  assert.deepEqual(same(manchester.cards.flat(), classic.cards.flat()), []); assert.deepEqual(same(manchester.tokens.map(t => t.name), classic.tokens.map(t => t.name)), []);
  assert.ok(!Object.values({ ...manchester.phrases, ...manchester.errors }).join('\n').match(/\b(house|houses|hotel|hotels|jail)\b/i), 'no Classic wording is left over');
});
