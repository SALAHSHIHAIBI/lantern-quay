import { N } from '../engine/board.ts';
import type { Event } from '../engine/types.ts';
/** How long the big screen spends showing an event. Computer captains and phones wait for it. */
export function eventMs(e: Event): number {
  switch (e.e) {
    case 'dice': return 1100;
    case 'move': return e.how === 'sail' ? Math.min(2200, 200 + 150 * ((e.to - e.from + N) % N || N)) : 900;
    case 'card': return 2600;
    case 'turn': return e.tide ? 2200 : 500;
    case 'bid': case 'pass': return 350;
    case 'over': return 1500;
    default: return 750;
  }
}
export const totalMs = (ev: Event[]) => ev.reduce((t, e) => t + eventMs(e), 0);
