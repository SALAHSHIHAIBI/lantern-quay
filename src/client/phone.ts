import { actor } from '../engine/engine.ts';
import type { ToClient } from '../table/protocol.ts';
import type { Command, View } from '../table/table.ts';
import type { Words } from './contract.ts';
import { Link, keep, lastTable, loadWords, myGames, redeem, store } from './link.ts';
import { Panel } from './panel.ts';
import { Picker } from './pick.ts';
import { esc } from './say.ts';
import { answer, gameList, gone, isPhone, knockList, linkCard, privateLink, roomCard, seatList, shareCard, upToDate } from './shared.ts';
import { play, useSounds, wake } from './sound.ts';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
let code = decodeURIComponent(location.pathname.split('/')[2] ?? '').toUpperCase().slice(0, 4) || lastTable(), name = store.get('name'), token = '', wasMine = false, held: View | null = null, shown: View | null = null, noteTimer = 0;
let words: Words, panel: Panel;
/** A computer that opens a phone link gets the board with its own controls beside it. */
const computer = !isPhone() && matchMedia('(pointer: fine)').matches && innerWidth >= 900;
const show = (id: string) => { ['join', 'lobby', 'panel', 'room'].forEach(x => { $(x).hidden = x !== id; }); if (id !== 'panel') board(false); if (id !== 'lobby') picker.stop(); };
const picker = new Picker($('pick'), t => cmd({ c: 'token', seat: shown!.you, token: t }));
/** The board is a page of its own inside this one, so the controls stay exactly as they were. It is fetched the first time somebody looks, and rests while nobody does. */
function board(on: boolean) {
  const map = $('map'); if (on === !map.hidden) return; map.hidden = !on; document.body.classList.toggle('boarding', on); let f = map.querySelector('iframe');
  if (on && f && f.dataset.code !== code) { f.remove(); f = null; }
  if (on && !f) { f = document.createElement('iframe'); f.title = 'The board'; f.dataset.code = code; f.src = `/play/${code}`; map.append(f); } else f?.contentWindow?.dispatchEvent(new Event('look'));
  // The phone's own Back button leaves the board, not the game.
  if (on) history.pushState({ board: true }, ''); else if (history.state?.board) history.back();
}
addEventListener('popstate', () => { if (!history.state?.board) panel?.home(); });
function note(text: string, keep = false) { $('note').textContent = text; $('note').hidden = !text; clearTimeout(noteTimer); if (!keep) noteTimer = window.setTimeout(() => { $('note').hidden = true; }, 3500); }
const cmd = (c: Command) => link.cmd(c);

const link = new Link(() => ({ m: 'join', code, name, token, rejoin: !!token }), (m: ToClient) => {
  if (m.m === 'joined') { upToDate(m.version); token = m.token; store.set(`seat-${code}`, token); store.set('name', name); store.set('code', code); history.replaceState(history.state, '', `/join/${code}`); }
  else if (m.m === 'error') { note(words.errors[m.code]); panel.free(); if (!token) { link.stop(); show('join'); } }
  else if (m.m === 'knocking') note('Waiting for the host to let you in…', true);
  else if (m.m === 'shared') sheet(m.pass);
  else if (m.m === 'gone') leave(words.errors[m.code]);
  else if (m.m === 'view') {
    $('knocks').innerHTML = words ? knockList(words, m.v, m.knocks) : ''; $('knocks').hidden = !m.knocks.length;
    // Let the big screen show the dice or the card before the phone gives it away.
    held = m.v; if (!m.busy || !shown) void draw(); else $('panel').classList.add('busy');
  } else if (m.m === 'shown' && held && m.seq >= held.seq) void draw();
}, up => note(up ? '' : 'Reconnecting…', !up));
function sheet(pass: string) { $('sheet').innerHTML = shareCard(pass) + '<button data-x="private">Show a private link to keep</button><button class="main" data-x="done">Done</button>'; $('sheet').hidden = false; }
function carry(pass: string) { void redeem(pass, !computer).then(r => { if ('to' in r) location.href = r.to; else { show('join'); note(words.errors[r.error]); } }); }
function leave(why: string) { token = ''; store.set(`seat-${code}`, ''); store.set('code', ''); link.stop(); held = shown = null; show('join'); note(why); }

async function design(id: string) { if (words?.id === id) return; words = await loadWords(id); panel.w = words; title(); }
function title() { document.title = words.title; document.querySelectorAll('[data-title]').forEach(e => { e.textContent = words.title; }); }
async function draw() {
  const v = shown = held!; await design(v.design); if (v !== shown) return;
  if (v.you < 0) { leave('You are no longer at this table'); return; }
  if (v.game && v.room.paused) { show('room'); wasMine = false; $('room').innerHTML = `${roomCard(words, v)}<div class="more"><button data-x="invite">Send friends the link</button><button data-x="home">Go to the start page</button></div>`; return; }
  if (v.game) {
    show('panel'); useSounds(words); const over = v.game.phase.k === 'over', mine = actor(v.game) === v.you;
    panel.update(v, v.you, (v.seats[v.you].auto ? '<div class="acts"><button data-x="resume" class="main">The computer is playing for you. Take over</button></div>' : over && v.host ? '<div class="acts"><button data-x="again" class="main">Play again</button><button data-x="lobby">Change players</button></div>' : ''));
    if (mine && !wasMine && navigator.userActivation?.hasBeenActive) navigator.vibrate?.(120); wasMine = mine; return;
  }
  show('lobby'); const full = v.seats.length >= 8;
  // Not redrawn with the rest, or the piece would jump out of the player's hand.
  const choosing = !!v.room.choosing; $('pick').hidden = !choosing; if (!choosing) picker.stop();
  else picker.motion = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'reduced' : 'full';
  if (choosing) picker.update(words, v, v.you); useSounds(words);
  const typing = document.activeElement?.id === 'rename' ? ($('rename') as HTMLInputElement).value : null;
  const few = v.seats.length < 2;
  $('rest').innerHTML = choosing ? `${v.host ? `<div class="acts"><button class="main big" ${few ? 'disabled' : ''} data-c='{"c":"start"}'>Start the game</button><button data-c='{"c":"choose","on":false}'>Back to joining</button></div>` : '<p>The host starts the game when everyone has chosen.</p>'}`
    : `<h1>You are in</h1><p>Table <b>${esc(v.code)}</b>. ${v.host ? 'Go on when everyone is here.' : 'When everyone is here, you choose your character.'}</p>${v.host ? `<div class="acts"><button class="main big" ${few ? 'disabled' : ''} data-c='{"c":"choose","on":true}'>${few ? 'Waiting for another player' : 'Choose characters'}</button></div>` : ''}${seatList(words, v, v.you, true)}
    <label class="field">Your name<input id="rename" maxlength="14" value="${esc(v.seats[v.you].name)}"></label>
    ${v.host ? `<h3>Add a computer player</h3><div class="three">${(['easy', 'steady', 'sharp'] as const).map(k => `<button ${full ? 'disabled' : ''} data-c='{"c":"addBot","skill":"${k}"}'>${k[0].toUpperCase() + k.slice(1)}</button>`).join('')}</div>` : ''}
    <div class="acts"><button data-c='{"c":"remove","seat":${v.you}}'>Leave the table</button></div>`;
  if (typing !== null && !choosing) { $<HTMLInputElement>('rename').value = typing; $('rename').focus(); }
  if (!choosing) $<HTMLInputElement>('rename').onchange = e => cmd({ c: 'rename', seat: v.you, name: (e.target as HTMLInputElement).value });
}
document.addEventListener('click', e => {
  const b = (e.target as Element).closest<HTMLElement>('[data-c],[data-x],[data-admit],[data-refuse],[data-go]'); if (!b) return;
  if (b.dataset.admit || b.dataset.refuse) { link.send(answer(b)); return; }
  if (b.dataset.go) { const at = b.dataset.code!; location.href = keep(at, b.dataset.go === 'host', store.get(`${b.dataset.go}-${at}`), true); return; }
  if (b.dataset.twice && !b.dataset.sure) { b.dataset.sure = '1'; b.textContent = b.dataset.twice; return; }
  if (b.dataset.c) cmd(JSON.parse(b.dataset.c));
  else if (b.dataset.x === 'menu') { const v = shown!; $('sheet').innerHTML = `<h2>Menu</h2><div class="acts"><button class="main" data-x="done">Keep playing</button><button data-x="invite">Invite friends</button><button data-x="share">Use another device too</button>${v.host && v.game?.phase.k !== 'over' ? '<button data-x="end">Stop the game for everyone</button>' : ''}<button data-x="home">Go to the start page</button></div><p>Table <b>${esc(v.code)}</b></p>`; $('sheet').hidden = false; }
  else if (b.dataset.x === 'home') { store.set('code', '-'); location.href = '/join'; }
  else if (b.dataset.x === 'private' || b.dataset.x === 'invite') { $('sheet').innerHTML = (b.dataset.x === 'private' ? linkCard('Your private link', privateLink(code, false, token), 'It always brings you back to your place, on any device. Keep it to yourself: whoever has it can play as you.', 'data-x="copyown"') : linkCard('Invite friends', `${location.origin}/join/${code}`, `Friends scan this, or open the link. They are in straight away. The code is <b>${esc(code)}</b>.`, 'data-x="copy"')) + '<button class="main" data-x="done">Done</button>'; $('sheet').hidden = false; }
  else if (b.dataset.x === 'copy') navigator.clipboard.writeText(`${location.origin}/join/${code}`).then(() => note('Link copied'), () => note('Copying is not possible in this browser'));
  else if (b.dataset.x === 'copyown') navigator.clipboard.writeText(privateLink(code, false, token)).then(() => note('Private link copied. Whoever has it can play as you'), () => note('Copying is not possible in this browser'));
  else if (b.dataset.x === 'share') link.send({ m: 'share', secret: token, name }); else if (b.dataset.x === 'done') $('sheet').hidden = true;
  else if (b.dataset.x === 'end') { if (b.dataset.sure) { $('sheet').hidden = true; cmd({ c: 'lobby' }); } else { b.dataset.sure = '1'; b.textContent = 'Press again to stop it'; } }
  else if (b.dataset.x === 'resume') cmd({ c: 'auto', seat: shown!.you, on: false }); else cmd({ c: b.dataset.x === 'again' ? 'restart' : 'lobby' });
});
// Six numbers bring a seat over from another device, and with it a name.
$('code').addEventListener('input', () => { const digits = /^\d/.test($<HTMLInputElement>('code').value); $('namebox').hidden = digits; $<HTMLInputElement>('name').required = !digits; });
$('join').querySelector('form')!.addEventListener('submit', e => {
  e.preventDefault(); const typed = $<HTMLInputElement>('code').value.replace(/\s/g, '').toUpperCase(); if (/^\d{6}$/.test(typed)) { carry(typed); return; } code = typed; name = $<HTMLInputElement>('name').value.trim(); token = store.get(`seat-${code}`); link.open();
});
const pass = /^#(\d{6})$/.exec(location.hash)?.[1], own = /^#([hs])\.([A-Z]{4})\.([0-9a-f]{32})$/.exec(location.hash);
if (own) location.replace(keep(own[2], own[1] === 'h', own[3], !computer));
else if (computer && !pass) location.replace(location.pathname.split('/')[2] ? `/play/${code}` : '/');
else void loadWords('classic').then(w => {
  words = w; title(); panel = new Panel($('panel'), w, a => cmd({ c: 'act', seat: -1, a, moves: shown!.moves }), (n, x, y) => link.send({ m: 'hold', n, x, y }));
  // Iphones cannot buzz, so the knocks can be heard as well.
  panel.hand.loose = true; panel.hand.knock = f => play('hit', 0.15 + f * 0.6); addEventListener('pointerup', wake);
  panel.onflip = seat => { navigator.vibrate?.([60, 40, 200]); cmd({ c: 'flip', seat }); }; panel.onboard = board; panel.head = '<button data-x="menu">Menu</button>';
  if (pass) { carry(pass); return; }
  $<HTMLInputElement>('code').value = code; $<HTMLInputElement>('name').value = name; show('join'); (code ? $('name') : $('code')).focus();
  token = code ? store.get(`seat-${code}`) : ''; if (token) link.open(); else void myGames().then(g => { $('mine').innerHTML = gameList(words, g); }, () => {});
}, gone);
