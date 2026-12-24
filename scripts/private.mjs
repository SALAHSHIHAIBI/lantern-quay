// The code is public, so nobody's own email address may go into a commit: not as author, not in a message, not in a file.
//   node scripts/private.mjs           checks what has not been pushed yet, and what is about to be committed
//   node scripts/private.mjs install   makes git run this before every commit and every push in this copy
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const ADDRESS = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g, FINE = /@users\.noreply\.github\.com$|^noreply@|@(?:[\w-]+\.)*example\.(?:com|org|net)$/i;
/** Addresses in a text that could belong to a person. */
export const personal = text => [...new Set((text.match(ADDRESS) ?? []).filter(a => !FINE.test(a)))];
const hide = a => a.replace(/^(.).*@/, '$1…@');

/** Stops with an error, without showing the whole address. */
export function check() {
  const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 2 ** 30 }), added = d => d.split('\n').filter(l => l.startsWith('+')).join('\n'), bad = [];
  const look = (where, text) => { for (const a of personal(text)) bad.push(`${where}: ${hide(a)}`); };
  look('Your git settings (user.email)', git('var', 'GIT_AUTHOR_IDENT') + git('var', 'GIT_COMMITTER_IDENT'));
  look('The files to commit', added(git('diff', '--cached', '--no-color', '-U0')));
  for (const c of git('rev-list', 'HEAD', '--not', '--remotes=origin').split('\n').filter(Boolean)) { const at = `Commit ${c.slice(0, 7)}`; look(`${at}, author or message`, git('show', '-s', '--format=%an %ae %cn %ce%n%B', c)); look(`${at}, files`, added(git('show', '--format=', '--no-color', '-U0', c))); }
  if (bad.length) throw new Error(`A personal email address would become public.\n${bad.join('\n')}`);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv[2] === 'install') { const dir = execFileSync('git', ['rev-parse', '--absolute-git-dir'], { encoding: 'utf8' }).trim(); for (const h of ['pre-commit', 'pre-push']) writeFileSync(join(dir, 'hooks', h), '#!/bin/sh\nexec node scripts/private.mjs\n', { mode: 0o755 }); console.log('Git now checks every commit and push in this copy.'); }
  else try { check(); } catch (e) { console.error(e.message); process.exit(1); }
}
