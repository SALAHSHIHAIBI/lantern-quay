// Plays a short game against a running server: node smoke.mjs http://address
const base = process.argv[2], fail = why => { console.error('Test game failed:', why); process.exit(1); };
for (const path of ['/', '/join/ABCD', '/designs.json', '/designs/classic/words.js', '/designs/classic/scene.js', '/designs/classic/style.css']) { const r = await fetch(base + path); if (!r.ok) fail(`${path} answered ${r.status}`); }
for (const path of ['/', '/join/ABCD']) if (!/\.js\?v=\d/.test(await (await fetch(base + path)).text())) fail(`${path} does not name the version of its files, so browsers may show an old game`);
const ws = new WebSocket(base.replace(/^http/, 'ws') + '/ws'), send = m => ws.send(JSON.stringify(m)), cmd = c => send({ m: 'cmd', id: Math.random().toString(36), c }); let step = 0, code = '';
setTimeout(() => fail('it took too long'), 100000);
ws.onopen = () => send({ m: 'host' }); ws.onclose = () => fail('the connection closed');
ws.onmessage = e => {
  const m = JSON.parse(e.data); if (m.m === 'error') fail(m.code); if (m.m === 'hosted') code = m.code; if (m.m !== 'view') return; send({ m: 'shown', seq: m.v.seq });
  if (!step) { step = 1; for (const skill of ['easy', 'steady', 'sharp']) cmd({ c: 'addBot', skill }); }
  else if (step === 1 && m.v.seats.length === 3) { step = 2; cmd({ c: 'start' }); }
  else if (step === 2 && m.v.moves >= 25) { step = 3; cmd({ c: 'lobby' }); }
  else if (step === 3 && !m.v.game) { ws.onclose = null; ws.close(); console.log(`A test game of 25 moves worked on table ${code}`); process.exit(0); }
};
