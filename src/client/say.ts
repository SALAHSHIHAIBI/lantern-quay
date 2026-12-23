// Turns engine codes into a design's words.
import { BOARD, CARDS, HOTEL, JAIL } from '../engine/board.ts';
import type { Event, State } from '../engine/types.ts';
import type { SeatView } from '../table/table.ts';
import type { PhraseKey, Words } from './contract.ts';

export const esc = (s: unknown) => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
export const fill = (text: string, x: Record<string, string | number> = {}) => text.replace(/\{(\w+)\}/g, (m, k) => (k in x ? String(x[k]) : m));
export const say = (w: Words, k: PhraseKey, x?: Record<string, string | number>) => fill(w.phrases[k], x);
export const nameOf = (w: Words, s: SeatView) => s.name || w.tokens[s.token].name;
export const colorOf = (w: Words, i: number) => { const b = BOARD[i]; return b.kind === 'street' ? w.groups[b.group].color : b.kind === 'station' ? w.kinds.stationColor : w.kinds.utilityColor; };
export const badge = (w: Words, token: number, cls = '') => { const t = w.tokens[token]; return `<i class="badge ${cls}" style="background:${t.color};color:${t.ink}"><svg viewBox="0 0 24 24" aria-hidden="true">${t.icon}</svg></i>`; };
export const chip = (w: Words, i: number) => `<i class="chip" style="background:${colorOf(w, i)}"></i>`;

export function describe(w: Words, e: Event, names: string[], s: State | null): string {
  const at = (i?: number) => (i === undefined ? '' : w.spaces[i]), m = w.money, lot = (l: string) => say(w, l === 'hotel' ? 'hotel' : 'house');
  const p = 'p' in e ? names[e.p] : '', go = (k: PhraseKey, x: Record<string, string | number> = {}) => say(w, k, { p, ...x });
  switch (e.e) {
    case 'turn': case 'call': case 'between': case 'pass': case 'leave': case 'stay': return go(`e-${e.e}`);
    case 'dice': return go(e.double ? 'e-double' : 'e-dice', { a: e.dice[0], b: e.dice[1] });
    case 'move': return go(e.how !== 'jail' && e.to === JAIL ? 'e-visit' : `e-${e.how}`, { space: at(e.to) });
    case 'card': return w.cards[e.deck][e.card];
    case 'pay': {
      const x = { p: names[e.from] ?? say(w, 'bank'), q: names[e.to] ?? say(w, 'bank'), n: m(e.amount), space: at(e.space) };
      if (e.from < 0) return say(w, e.why === 'go' ? 'e-go' : 'e-gain', { ...x, p: x.q });
      if (e.why === 'card') return say(w, e.to < 0 ? 'e-cost' : 'e-gift', x);
      return say(w, e.why === 'mortgage' ? 'e-interest' : e.why === 'go' ? 'e-go' : `e-${e.why}`, x);
    }
    case 'owe': return go('e-owe', { n: m(e.amount) });
    case 'deed': return go(e.how === 'bought' ? 'e-bought' : 'e-auctioned', { space: at(e.space), n: m(e.price) });
    case 'auction': return e.lot === 'deed' ? go('e-auction', { space: at(e.space) }) : go('e-lot-auction', { thing: lot(e.lot) });
    case 'unsold': return e.lot === 'deed' ? go('e-unsold', { space: at(e.space) }) : go('e-lot-unsold', { thing: lot(e.lot) });
    case 'bid': return go('e-bid', { n: m(e.amount) });
    case 'claim': case 'want': return go(`e-${e.e}`, { thing: lot(e.lot) });
    case 'won': return go('e-won', { thing: lot(e.lot), n: m(e.price) });
    case 'build': return go((s?.deeds[e.space].level ?? 0) >= HOTEL ? 'e-build-hotel' : 'e-build', { space: at(e.space) });
    case 'sell': case 'mortgage': case 'unmortgage': return go(`e-${e.e}`, { space: at(e.space) });
    case 'strip': return go('e-strip', { space: w.groups[e.group].name });
    case 'offer': case 'traded': case 'refused': return say(w, `e-${e.e}`, { p: names[e.from], q: names[e.to] });
    case 'free': return go(`e-free-${e.how}`);
    case 'quit': return go('e-quit');
    case 'out': return go(e.to < 0 ? 'e-out-bank' : 'e-out', { q: names[e.to] ?? '' });
    case 'over': return say(w, 'e-over', { p: names[e.winner] });
  }
}
/** What is missing from a design, or lists of the wrong length. The build refuses a design with any. */
export function problems(w: Words): string[] {
  const out: string[] = [], need = (what: string, have: number, want: number) => { if (have !== want) out.push(`${what}: ${have} instead of ${want}`); };
  need('spaces', w.spaces.length, BOARD.length); need('groups', w.groups.length, 8); need('decks', w.decks.length, CARDS.length); need('tokens', w.tokens.length, 8);
  CARDS.forEach((d, i) => need(`cards in deck ${i}`, w.cards[i]?.length ?? 0, d.length));
  for (const [k, v] of Object.entries({ ...w.phrases, ...w.errors })) if (!v) out.push(`empty text: ${k}`);
  if (new Set(w.spaces.filter((_, i) => 'price' in BOARD[i])).size !== 28) out.push('two deeds share a name');
  return out;
}
