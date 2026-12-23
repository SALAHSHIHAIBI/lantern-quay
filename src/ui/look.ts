// Shared drawing helpers: captain colours and sails, icons, and event wording.
import { BOARD, CARDS, DISTRICTS } from '../engine/board.ts';
import type { Event } from '../engine/types.ts';
export const esc = (x: unknown) => String(x).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
export const coins = (n: number) => Math.round(n).toLocaleString('en-US');
/** Each captain has a colour and a sail mark, so nobody has to rely on colour alone. */
export const CAPTAINS = [
  { color: '#d8412f', mark: '<circle cx="0" cy="0" r="6"/>' },
  { color: '#1f6fc4', mark: '<path d="M0-7 7 6H-7z"/>' },
  { color: '#f2b61c', mark: '<rect x="-6" y="-6" width="12" height="12"/>' },
  { color: '#2f9a4b', mark: '<path d="M0-8 7 0 0 8-7 0z"/>' },
  { color: '#8a47b8', mark: '<path d="M-2.5-7h5v4.500h4.500v5h-4.500V7h-5V2.500H-7v-5h4.500z"/>' },
  { color: '#23262e', mark: '<path d="M0-8 2.300-2.500 8-2.500 3.500 1.200 5.200 7 0 3.500-5.200 7-3.500 1.200-8-2.500-2.300-2.500z"/>' },
];
export const badge = (p: number, size = 28) =>
  `<svg class="badge" width="${size}" height="${size}" viewBox="-12 -12 24 24" aria-hidden="true"><circle r="12" fill="${CAPTAINS[p].color}"/><g fill="#fff">${CAPTAINS[p].mark}</g></svg>`;
export const boat = (p: number) => {
  const c = CAPTAINS[p];
  return `<ellipse cx="0" cy="17" rx="25" ry="5" fill="#0b4650" opacity=".35"/>
  <path d="M-1-30v38" stroke="#4a3020" stroke-width="3"/><path d="M2-30C22-22 24-6 22 4H2z" fill="#fffaf0" stroke="#33251c" stroke-width="1.500"/>
  <g transform="translate(11 -7) scale(.95)" fill="${c.color}">${c.mark}</g><path d="M-4-24C-14-14-17-4-17 4h13z" fill="${c.color}" stroke="#33251c" stroke-width="1.500"/>
  <path d="M-26 6h52c-3 9-8 13-14 13h-24c-7 0-12-5-14-13z" fill="${c.color}" stroke="#33251c" stroke-width="2"/><path d="M-22 10h44" stroke="#fff" stroke-width="2" opacity=".7"/>`;
};
const I: Record<string, string> = {
  gate: '<path d="M-18 16V-4a18 18 0 0 1 36 0v20h-9V-3a9 9 0 0 0-18 0v19z" fill="#b5532e"/><path d="M-22 16h44" stroke="#33251c" stroke-width="3"/><path d="M0-22v-8l9 4-9 4" fill="#e8432e"/>',
  card: '<path d="M-5-18h10v8c7 3 9 8 9 14v8q0 4-4 4h-20q-4 0-4-4V4c0-6 2-11 9-14z" fill="#8fd0b8" stroke="#24594c" stroke-width="2"/><path d="M-5-22h10v5H-5z" fill="#a56a3a"/><path d="M-7 1 6-2v11l-13 3z" fill="#fff6dd" stroke="#8c6a3c"/>',
  ferry: '<path d="M-24 4h48l-7 13h-34z" fill="#d8412f"/><path d="M-15-8h30V4h-30z" fill="#fffaf0" stroke="#33251c" stroke-width="1.500"/><path d="M-10-4h5v4h-5zM-2-4h5v4h-5zM6-4h5v4H6z" fill="#3b8fa3"/><path d="M-2-18h8v10h-8z" fill="#33251c"/>',
  works: '<circle r="15" fill="none" stroke="#6b4a2f" stroke-width="5"/><path d="M0-19v38M-19 0h38M-13-13l26 26M13-13l-26 26" stroke="#6b4a2f" stroke-width="3"/><circle r="4" fill="#e8a13a"/>',
  dues: '<circle cx="-6" cy="5" r="11" fill="#e8b23a" stroke="#7d5a12" stroke-width="2"/><circle cx="8" cy="-4" r="11" fill="#f3c95c" stroke="#7d5a12" stroke-width="2"/><path d="M8-9v10M5-6h6" stroke="#7d5a12" stroke-width="2"/>',
  fog: '<g stroke="#7f98a3" stroke-width="5" stroke-linecap="round"><path d="M-18-11h26M-8-1h27M-20 9h30M-4 18h20"/></g>',
  fair: '<path d="M-22 0 0-20 22 0z" fill="#e8432e"/><path d="M-11 0 0-20 11 0z" fill="#fff6dd"/><path d="M-18 0h36v17h-36z" fill="#f6d9a0"/><path d="M-5 17V5H5v12z" fill="#7a4bb0"/><path d="M0-20v-8l8 3-8 3" fill="#f2b61c"/>',
  lost: '<circle r="19" fill="#fffaf0" stroke="#33251c" stroke-width="2.500"/><path d="M-9 11-2-3 9-11 3 3z" fill="#e8432e"/><circle r="2.500" fill="#33251c"/>',
  ice: '<path d="M-16-6 0-15 16-6v13L0 16l-16-9z" fill="#bfe6ef" stroke="#3b8fa3" stroke-width="2"/><path d="M-16-6 0 3l16-9M0 3v13" fill="none" stroke="#3b8fa3" stroke-width="2"/>',
};
export const icon = (i: number) => I[BOARD[i].name === 'Ice House' ? 'ice' : BOARD[i].kind] ?? '';
export const districtColor = (i: number) => { const b = BOARD[i]; return b.kind === 'pier' ? DISTRICTS[b.district].color : b.kind === 'ferry' ? '#3b8fa3' : '#6b4a2f'; };
export const lights = (level: number) => level === 4 ? 'Beacon' : level ? `${level} lantern${level > 1 ? 's' : ''}` : 'Unlit';

export function describe(e: Event, names: string[]): string {
  const n = (i: number) => (i < 0 ? 'the harbour' : names[i]), sp = (i: number) => BOARD[i].name;
  switch (e.e) {
    case 'turn': return e.tide ? `The tide rises! All tolls go up. ${n(e.p)} to play.` : `${n(e.p)} to play`;
    case 'dice': return `${n(e.p)} rolled ${e.dice[0]} and ${e.dice[1]}${e.double ? ', a double' : ''}`;
    case 'move': return e.how === 'fog' ? `${n(e.p)} is lost in the fog` : `${n(e.p)} ${e.how === 'back' ? 'drifted back' : 'sailed'} to ${sp(e.to)}`;
    case 'card': return CARDS[e.card].text;
    case 'pay': return e.from < 0 ? `${n(e.to)} collected ${coins(e.amount)} from ${e.why}` : `${n(e.from)} paid ${n(e.to)} ${coins(e.amount)} for ${e.why}`;
    case 'owe': return `${n(e.p)} must raise ${coins(e.amount)} for ${e.why}`;
    case 'deed': return e.how === 'auction' ? `${n(e.p)} won ${sp(e.space)} for ${coins(e.price)}` : `${n(e.p)} bought ${sp(e.space)} for ${coins(e.price)}`;
    case 'auction': return `${sp(e.space)} goes to auction`;
    case 'bid': return `${n(e.p)} bids ${coins(e.amount)}`;
    case 'pass': return `${n(e.p)} is out of the bidding`;
    case 'unsold': return `Nobody wanted ${sp(e.space)}`;
    case 'build': return `${n(e.p)} lit up ${sp(e.space)}`;
    case 'sell': return `${n(e.p)} sold a light from ${sp(e.space)}`;
    case 'strip': return `${n(e.p)} sold every light in ${DISTRICTS[e.district].name}`;
    case 'pawn': return `${n(e.p)} pawned ${sp(e.space)}`;
    case 'redeem': return `${n(e.p)} redeemed ${sp(e.space)}`;
    case 'offer': return `${n(e.from)} offers ${n(e.to)} a trade`;
    case 'traded': return `${n(e.from)} and ${n(e.to)} shook hands`;
    case 'refused': return `${n(e.to)} turned the trade down`;
    case 'fogOut': return e.how === 'doubles' ? `A double! ${n(e.p)} finds the way out` : e.how === 'flare' ? `${n(e.p)} fires a flare and sails clear` : `The pilot guides ${n(e.p)} out`;
    case 'fogStay': return `${n(e.p)} is still in the fog`;
    case 'out': return e.to < 0 ? `${n(e.p)} has run aground` : `${n(e.p)} has run aground. ${n(e.to)} takes everything`;
    case 'over': return `${n(e.winner)} wins!`;
  }
}
