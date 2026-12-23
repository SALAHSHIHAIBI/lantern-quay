import { networkInterfaces } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.ts';
import { Store, openEmbedded, openPostgres } from './store.ts';

declare const VERSION: string;
const env = process.env, port = Number(env.PORT ?? 8090), here = dirname(fileURLToPath(import.meta.url));

/** The address phones should use at home. A real network card beats virtual ones made by VPNs, WSL or Docker. */
function lanAddress(): string {
  const found = Object.entries(networkInterfaces()).flatMap(([name, list]) =>
    (list ?? []).filter(a => a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.')).map(a => ({ name, ip: a.address })));
  const score = (x: { name: string; ip: string }) =>
    (/(vethernet|wsl|docker|br-|veth|virtual|vmware|vbox|tailscale|tun|tap|zt)/i.test(x.name) ? 0 : 10) + (x.ip.startsWith('192.168.') ? 3 : x.ip.startsWith('10.') ? 2 : 1);
  return found.sort((a, b) => score(b) - score(a))[0]?.ip ?? 'localhost';
}
const base = (env.PUBLIC_URL ?? `http://${lanAddress()}:${port}`).replace(/\/$/, '');
// PGDATABASE names a PostgreSQL database. Without it, games are kept in a folder on this computer.
const db = env.PGDATABASE ? await openPostgres() : await openEmbedded(env.SAVES ?? join(here, '..', 'saves'));
const app = createApp({ store: new Store(db), publicDir: join(here, 'public'), base, version: VERSION, proxied: env.PROXIED === '1' });
try { await app.listen(port, env.HOST); } catch (e) {
  console.error((e as NodeJS.ErrnoException).code === 'EADDRINUSE' ? `Port ${port} is taken. Set PORT to another number.` : e); process.exit(1);
}
console.log(`Version ${VERSION} is open at ${base} (port ${port}).`);
let closing = false;
for (const sig of ['SIGTERM', 'SIGINT'] as const) process.on(sig, () => { if (closing) return; closing = true; void app.close().then(() => process.exit(0)); });
