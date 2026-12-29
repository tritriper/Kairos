import { rm } from 'node:fs/promises';
import path from 'node:path';
import { serve } from '@hono/node-server';
import { sources } from '../sources/index.ts';
import { createApp } from './app.ts';
import { Backups } from './backups.ts';
import { readConfig } from './config.ts';
import { Runner } from './runner.ts';
import { Sessions } from './session.ts';
import { Store } from './store.ts';
import { Streets } from './streets.ts';

const config = readConfig(process.env);
const importDir = path.join(config.dataDir, 'imports');
// First: it fails if another server has the data, before anything below touches it.
const store = new Store(config.dataDir);
// Files left by an import that a restart cut short.
await rm(importDir, { recursive: true, force: true });

const runner = new Runner(store, sources, config.secretKey);
const backups = new Backups(store, path.join(config.dataDir, 'backups'));
const streets = new Streets(config.dataDir);
const app = createApp({
  store,
  streets,
  runner,
  sessions: new Sessions(config.secretKey, config.maintainerCode, store),
  importDir,
  pageDir: config.pageDir,
});
// A big file sent from a phone takes longer than the 5 minutes Node allows.
const serverOptions = { requestTimeout: 3_600_000 };
const server = serve({ fetch: app.fetch, port: config.port, serverOptions }, ({ port }) => console.log(`Kairos on port ${port}`));
runner.start();

for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.once(signal, async () => {
    server.close();
    backups.stop();
    await Promise.all([runner.stop(), streets.stop()]);
    store.close();
    process.exit(0);
  });
}
// Last: the first copy blocks everything, and a stop asked meanwhile must not be lost.
backups.start();
