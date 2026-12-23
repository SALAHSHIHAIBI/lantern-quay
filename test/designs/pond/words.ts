// A throwaway design that proves the split: other words, another currency, a round board. It is never released.
import classic from '../../../src/designs/classic/words.ts';
import type { Words } from '../../../src/client/contract.ts';
import { BOARD } from '../../../src/engine/board.ts';

const swap = (s: string) => s.replace(/£(\d+)/g, '$1 flies').replace(/hotel/g, 'palace').replace(/Hotel/g, 'Palace').replace(/house/g, 'lily').replace(/House/g, 'Lily').replace(/\bjail\b/gi, 'the net').replace(/\bGo\b(?! to| back| straight)/g, 'Spring').replace(/Crown Gate|Guildhall Square|Orchard Way|South Station/g, n => `${n === 'South Station' ? 'Log' : 'Pad'} ${classic.spaces.indexOf(n)}`);
const all = <T extends Record<string, string>>(x: T) => Object.fromEntries(Object.entries(x).map(([k, v]) => [k, swap(v)])) as T;
const words: Words = {
  ...classic, id: 'pond', title: 'Frog Tycoon', tagline: 'Own the pond.', money: n => `${n} flies`,
  spaces: BOARD.map((b, i) => (b.kind === 'street' ? `Pad ${i}` : b.kind === 'station' ? `Log ${i}` : b.kind === 'utility' ? `Spring ${i}` : { go: 'Spring', jail: 'The net', parking: 'Sunny rock', gotojail: 'Heron!', card: 'Ripple', tax: 'Pike' }[b.kind])),
  decks: [{ name: 'Splash', color: '#2f9ab5' }, { name: 'Ripple', color: '#5bb56a' }], cards: classic.cards.map(d => d.map(swap)), phrases: all(classic.phrases), errors: all(classic.errors),
};
export default words;
