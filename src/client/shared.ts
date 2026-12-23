import qrcode from 'qrcode-generator';
import type { View } from '../table/table.ts';
import type { MyGame } from '../table/protocol.ts';
import type { Words } from './contract.ts';
import { badge, esc, nameOf, say } from './say.ts';
declare const VERSION: string;
/** A page left open across a release loads the new version once. */
export function upToDate(version: string) {
  if (version === VERSION) return;
  try { if (sessionStorage.getItem('di-reload') === version) return; sessionStorage.setItem('di-reload', version); } catch { return; }
  location.reload();
}
/** A phone holds the controls; anything bigger shows the board. */
export const isPhone = () => matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 600;
export const qr = (text: string) => { const q = qrcode(0, 'M'); q.addData(text); q.make(); return `<div class="qr">${q.createSvgTag({ scalable: true, margin: 0 })}</div>`; };
/** What to do with a short code, shown on the device it comes from. */
export const shareCard = (pass: string) => `<h2>Use another device too</h2>${qr(`${location.origin}/join#${pass}`)}<p>Scan this with the other device. Or open <b>${esc(location.host)}</b> on it and enter</p><strong class="pass">${pass.slice(0, 3)} ${pass.slice(3)}</strong><p>It works once, for five minutes. Both devices stay in the game.</p>`;
/** A link with this browser's own key in it. Whoever has it can play as them, so it is only copied when asked for. */
export const privateLink = (code: string, host: boolean, secret: string) => `${location.origin}/join#${host ? 'h' : 's'}.${code}.${secret}`;
type Knock = { id: number; name: string; seat: number };
/** People at the door. In a running game the host also says which empty seat they get. */
export const knockList = (w: Words, v: View, list: Knock[]) => list.map(k => {
  const who = esc(k.name || 'Someone'), seat = (i: number) => esc(nameOf(w, v.seats[i])), no = `<button data-refuse="${k.id}">No</button>`;
  if (!v.game) return `<div><p><b>${who}</b> wants to join</p><button class="main" data-admit="${k.id}">Let ${who} in</button>${no}</div>`;
  if (k.seat >= 0) return `<div><p><b>${who}</b> wants to come back on a new device. Is it really them?</p><button class="main" data-admit="${k.id}">Let ${who} in</button>${no}</div>`;
  return `<div><p><b>${who}</b> wants to join. Whose place do they take?</p>${v.seats.map((s, i) => (s.online ? '' : `<button data-admit="${k.id}" data-seat="${i}">Take over for ${seat(i)}</button>`)).join('')}${no}</div>`;
}).join('');
export const answer = (b: HTMLElement) => ({ m: 'admit' as const, id: Number(b.dataset.admit ?? b.dataset.refuse), ok: !!b.dataset.admit, ...(b.dataset.seat ? { seat: Number(b.dataset.seat) } : {}) });
/** A paused game: who is back, and what this person can do about it. */
export function roomCard(w: Words, v: View): string {
  const r = v.room, host = v.host && v.you < 0, c = (x: object) => `data-c="${esc(JSON.stringify(x))}"`, missing = v.seats.filter((s, i) => !s.online && !v.game!.players[i].out).map(s => nameOf(w, s)), names = missing.length > 1 ? `${missing.slice(0, -1).join(', ')} and ${missing.at(-1)}` : missing[0] ?? '';
  const seats = v.seats.map((s, i) => `<li class="${s.online ? '' : 'gone'}">${badge(w, s.token)}<b>${esc(nameOf(w, s))}<small>${v.game!.players[i].out ? 'Out of the game' : s.kind === 'bot' ? 'Computer' : !s.online ? 'Not back yet' : r.asked.includes(i) ? 'Here, and wants to go on' : 'Here'}</small></b>${host && !s.online && !v.game!.players[i].out ? `<button class="warn" data-twice="${esc(say(w, 'h-quit', { p: nameOf(w, s) }))}" ${c({ c: 'surrender', seat: i })}>${esc(say(w, 'b-quit'))}</button>` : ''}</li>`).join('');
  const wants = r.asked.filter(i => !v.seats[i]?.online).map(i => nameOf(w, v.seats[i]));
  return `<h2>The game is paused</h2><p>Round ${v.game!.round}. ${r.paused === 'host' ? 'The host paused it.' : 'Everyone left, so it waited.'} Nothing is lost.</p><ul class="seats">${seats}</ul>${host && wants.length ? `<p><b>${esc(wants.join(', '))}</b> asked to go on while you were away.</p>` : ''}
    ${host ? `<button class="main big" ${c({ c: 'resume' })}>${missing.length ? `Continue without ${esc(names)}` : 'Continue the game'}</button>${missing.length ? '<p>The computer plays for anyone missing, until they are back. Someone new can also join with the code, and you choose their place.</p>' : ''}`
      : v.you < 0 ? '' : `${r.asked.includes(v.you) ? '<p><b>You asked to go on.</b></p>' : `<button class="main big" ${c({ c: 'ask' })}>Ask to continue</button>`}<p>${v.led ? 'The host decides when the game goes on.' : 'The host is not here yet. Send everyone the link. With two or more players here, the game goes on without the host once you all ask.'}</p>`}
    <div class="side">${qr(`${location.origin}/join/${v.code}`)}<p>Scan to come back, or open <b>${esc(location.host)}</b> and enter <b>${esc(v.code)}</b></p></div>`;
}
/** A link, as a code to scan and as something to copy. `copy` is the button's attribute. */
export const linkCard = (title: string, url: string, text: string, copy: string) => `<h2>${title}</h2>${qr(url)}<p>${text}</p><button ${copy}>Copy the link</button>`;
/** Games to go back to, for the start page. */
export const gameList = (w: Words, games: MyGame[]) => games.length ? `<h3>Your games</h3>${games.map(g => `<button class="old" data-go="${g.host ? 'host' : 'seat'}" data-code="${g.code}">${g.seats.map(s => badge(w, s.token)).join('')}<span>${esc(g.seats.map(s => s.name || w.tokens[s.token].name).join(', ') || `Table ${g.code}`)}<small>${[g.host ? 'Your table' : 'You played here', g.status === 'lobby' ? 'Not started' : g.status === 'finished' ? 'Finished' : g.here ? `${g.here} here now` : `Paused in round ${g.round}`, g.code].join(' · ')}</small></span></button>`).join('')}` : '';
export const gone = () => { document.body.innerHTML = '<p style="font:20px system-ui;padding:2em;color:#fff">The game could not load. Check your connection and refresh the page.</p>'; };
/** Everyone at the table. A press on somebody's piece chooses another: for a person on this screen with the picker, for a computer player simply the next. `you` is -1 on a big screen, and `inline` means the picker is on the page already. */
export function seatList(w: Words, v: View, you: number, inline = false): string {
  return `<ul class="seats">${v.seats.map((s, i) => {
    const mine = you < 0 || i === you || s.kind === 'bot', kind = s.kind === 'bot' ? `Computer, ${s.skill}` : i === you ? 'You' : !s.online ? 'Away' : s.board ? 'On their own screen' : s.kind === 'phone' ? 'On a phone' : s.pad >= 0 ? `Controller ${s.pad + 1}` : you < 0 ? 'On this screen' : 'On the host\'s screen';
    const next = Array.from({ length: 7 }, (_, k) => (s.token + k + 1) % 8).find(t => !v.seats.some(o => o.token === t)), picks = mine && s.kind !== 'bot';
    return `<li><button class="token" ${picks ? (inline ? 'disabled' : '') : mine && next !== undefined ? '' : 'disabled'} aria-label="Change piece, now ${esc(w.tokens[s.token].name)}" ${picks ? `data-pick="${i}"` : `data-c='{"c":"token","seat":${i},"token":${next ?? s.token}}'`}>${badge(w, s.token)}</button><b>${esc(nameOf(w, s))}<small>${kind}</small></b>${picks && !inline ? `<button class="choose" data-k="pick${i}" data-pick="${i}" aria-label="Choose a piece for ${esc(nameOf(w, s))}">Choose</button>` : ''}${mine && i !== you ? `<button class="x" aria-label="Remove ${esc(nameOf(w, s))}" data-c='{"c":"remove","seat":${i}}'>×</button>` : ''}</li>`;
  }).join('')}</ul>`;
}
