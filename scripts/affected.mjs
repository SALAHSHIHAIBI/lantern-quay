// Which browser tests a change needs. A small change that only touches parts listed here gets a quick check.
// Anything else (the rules, the table, the server, joining, saved games, or a file nobody listed) gets the full one.
const PARTS = [
  [/^(docs\/.*|.*\.md|test\/[^/]+\.test\.ts|deploy\/release\.mjs|scripts\/(affected|browser|private)\.mjs)$/, ''], // not in the game, or covered by the unit tests
  [/^src\/client\/three\/walk\.ts$/, 'play show'],
  [/^src\/client\/three\/(dice|held|toss)\.ts$/, 'play throw'],
  [/^src\/client\/(three\/cast|pick)\.ts$/, 'cast'],
  [/^src\/client\/three\/apart\.ts$/, 'flip'],
  [/^src\/client\/three\//, 'play show throw phone flip'],
  [/^src\/client\/(throw|loose|input)\.ts$/, 'throw phone'],
  [/^src\/client\/(sound|story)\.ts$/, 'sound'],
  [/^src\/client\/panel\.ts$/, 'bid phone play'],
  [/^src\/client\/phone\.(ts|css|html)$/, 'phone bid cast throw'],
  [/^src\/designs\/[^/]+\/(talk\/|audio\/|(talk|adults)\.ts$|sounds\.ts$)/, 'sound'],
  [/^src\/designs\/[^/]+\/cast\.ts$/, 'cast'],
  [/^src\/designs\/[^/]+\/words\.ts$/, 'play'],
  [/^src\/designs\/[^/]+\//, 'play show cast flip'],
];
/** The names of the browser tests to run, or why everything has to be tested. */
export function affected(files) {
  const need = new Set();
  for (const f of files) {
    const own = /^test\/browser\/(\w+)\.test\.ts$/.exec(f); if (own) { need.add(own[1]); continue; }
    const part = PARTS.find(([is]) => is.test(f)); if (!part) return { full: f };
    for (const t of part[1].split(' ').filter(Boolean)) need.add(t);
  }
  return { tests: [...need].sort() };
}
