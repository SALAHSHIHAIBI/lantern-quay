import type { View } from '../table/table.ts';
import type { Words } from './contract.ts';
import { badge, esc, nameOf } from './say.ts';
declare const VERSION: string;
/** A page left open across a release loads the new version once. */
export function upToDate(version: string) {
  if (version === VERSION) return;
  try { if (sessionStorage.getItem('di-reload') === version) return; sessionStorage.setItem('di-reload', version); } catch { return; }
  location.reload();
}
export const gone = () => { document.body.innerHTML = '<p style="font:20px system-ui;padding:2em;color:#fff">The game could not load. Check your connection and refresh the page.</p>'; };
/** Everyone at the table, each with a row of pieces to choose from. `you` is -1 on a big screen. */
export function seatList(w: Words, v: View, you: number): string {
  return `<ul class="seats">${v.seats.map((s, i) => {
    const mine = you < 0 || i === you || s.kind === 'bot', kind = s.kind === 'bot' ? `Computer, ${s.skill}` : i === you ? 'You' : s.kind === 'phone' ? (s.online ? 'On a phone' : 'Phone away') : s.pad >= 0 ? `Controller ${s.pad + 1}` : 'On this screen';
    const next = Array.from({ length: 7 }, (_, k) => (s.token + k + 1) % 8).find(t => !v.seats.some(o => o.token === t));
    return `<li><button class="token" ${mine && next !== undefined ? '' : 'disabled'} aria-label="Change piece, now ${esc(w.tokens[s.token].name)}" data-c='{"c":"token","seat":${i},"token":${next ?? s.token}}'>${badge(w, s.token)}</button><b>${esc(nameOf(w, s))}<small>${kind}</small></b>${mine && i !== you ? `<button class="x" aria-label="Remove ${esc(nameOf(w, s))}" data-c='{"c":"remove","seat":${i}}'>×</button>` : ''}</li>`;
  }).join('')}</ul>`;
}
