import { randomUUID } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { mkdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { serveStatic } from '@hono/node-server/serve-static';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { compress } from 'hono/compress';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { etag } from 'hono/etag';
import { HTTPException } from 'hono/http-exception';
import { secureHeaders } from 'hono/secure-headers';
import { z } from 'zod';
import { messageOf } from './reader.ts';
import type { Runner } from './runner.ts';
import type { Sessions } from './session.ts';
import type { Store } from './store.ts';

const COOKIE = 'kairos';
const COOKIE_DAYS = 365;
const MAX_NOTEBOOK_BYTES = 5 * 1024 ** 2;
const MAX_MAP_BYTES = 100 * 1024 ** 2;
const MAX_IMPORT_BYTES = 1024 ** 3;

const notebookSchema = z.record(
  z.string().min(1),
  z.strictObject({
    name: z.string(),
    favourite: z.boolean(),
    done: z.boolean(),
    note: z.string(),
    // Always the same length: the instants are compared as text.
    changedAt: z.iso.datetime({ precision: 3 }),
  }),
);

/** The file of the map: see ADR 0016. */
const mapSchema = z.strictObject({
  tiles: z
    .record(z.string().regex(/^\d+\/\d+\/\d+$/), z.base64().min(1))
    // An empty map would erase a good one.
    .refine((tiles) => Object.keys(tiles).length > 0),
  tracks: z.record(z.string().min(1), z.array(z.string().regex(/^[?-~]+$/)).min(1)),
});

const mapLimit = bodyLimit({
  maxSize: MAX_MAP_BYTES,
  onError: () => {
    throw new HTTPException(413, { message: 'Fichier trop gros (100 Mo au plus).' });
  },
});

interface Parts {
  store: Store;
  runner: Runner;
  sessions: Sessions;
  importDir: string;
  pageDir: string;
}

/** The web server: the API, then the page. */
export function createApp({ store, runner, sessions, importDir, pageDir }: Parts): Hono {
  const app = new Hono();
  app.use(compress());
  app.use(
    secureHeaders({
      contentSecurityPolicy: { defaultSrc: ["'self'"], imgSrc: ["'self'", 'data:'], frameAncestors: ["'none'"] },
      referrerPolicy: 'no-referrer',
    }),
  );
  app.use(async (c, next) => {
    await next();
    c.header('X-Robots-Tag', 'noindex, nofollow');
  });
  app.onError((error, c) => {
    if (error instanceof HTTPException) return c.json({ error: error.message }, error.status);
    console.error(error);
    return c.json({ error: 'Erreur du serveur.' }, 500);
  });

  app.get('/healthz', (c) => c.text('ok'));
  app.get('/robots.txt', (c) => c.text('User-agent: *\nDisallow: /\n'));

  const api = new Hono();
  // `SameSite=Strict` lets sibling subdomains through; this does not. Works behind a proxy that ends HTTPS.
  api.use(async (c, next) => {
    const from = c.req.header('Sec-Fetch-Site');
    if (c.req.method !== 'GET' && from !== undefined && from !== 'same-origin') {
      throw new HTTPException(403, { message: 'Demande venue d’un autre site.' });
    }
    await next();
  });
  api.use(async (c, next) => {
    await next();
    // The browser may keep the answer, but must ask again each time.
    c.header('Cache-Control', 'private, no-cache');
  });

  api.post('/session', bodyLimit({ maxSize: 1024 }), async (c) => {
    const { code } = await body(c.req.raw, z.object({ code: z.string() }));
    const cookie = sessions.open(code);
    if (cookie === 'locked') throw new HTTPException(429, { message: 'Trop d’essais. Réessaie dans 15 minutes.' });
    if (cookie === null) throw new HTTPException(401, { message: 'Ce code n’est pas le bon.' });
    setCookie(c, COOKIE, cookie, {
      httpOnly: true,
      secure: true,
      sameSite: 'Strict',
      path: '/',
      maxAge: COOKIE_DAYS * 86_400,
    });
    return c.body(null, 204);
  });

  // Everything below needs a personal code.
  api.use(async (c, next) => {
    if (!sessions.isOpen(getCookie(c, COOKIE))) throw new HTTPException(401, { message: 'Code personnel demandé.' });
    await next();
  });

  api.delete('/session', (c) => {
    deleteCookie(c, COOKIE, { path: '/', secure: true });
    return c.body(null, 204);
  });

  api.get('/opportunities', etag(), (c) => c.body(store.opportunitiesJson(), 200, { 'Content-Type': 'application/json' }));

  api.get('/places', etag(), async (c) => {
    const places = await runner.places().catch((error: unknown) => {
      throw new HTTPException(503, { message: messageOf(error) });
    });
    return c.json(places);
  });

  api.get('/map', (c) => c.json(store.map()));
  for (const part of ['tiles', 'tracks'] as const) {
    api.get(`/map/${part}`, etag(), (c) => c.body(store.mapJson(part), 200, { 'Content-Type': 'application/json' }));
  }
  api.post('/map', mapLimit, async (c) => {
    const { tiles, tracks } = await body(c.req.raw, mapSchema, 'Ce fichier n’est pas une carte Kairos.');
    store.saveMap(
      new Date().toISOString(),
      Object.entries(tiles),
      Object.entries(tracks).map(([id, lines]) => ({ id, lines })),
    );
    return c.json(store.map());
  });

  // One exchange in both directions: the phone sends all it keeps, and gets everything back.
  api.post('/notebook', bodyLimit({ maxSize: MAX_NOTEBOOK_BYTES }), async (c) => {
    store.mergeNotebook(await body(c.req.raw, notebookSchema));
    return c.json(store.notebook());
  });

  api.get('/sources', (c) => c.json(runner.views()));

  const find = (id: string) => {
    const source = runner.find(id);
    if (!source) throw new HTTPException(404, { message: 'Source inconnue.' });
    return source;
  };

  api.put('/sources/:id/enabled', async (c) => {
    const source = find(c.req.param('id'));
    const { enabled } = await body(c.req.raw, z.object({ enabled: z.boolean() }));
    if (enabled && !source.everyHours) throw refuse('Cette source ne tourne pas toute seule.');
    if (enabled && !runner.isUnlocked(source)) throw refuse('Il manque le token.');
    runner.setEnabled(source, enabled);
    return c.json(runner.view(source));
  });

  api.post('/sources/:id/test', async (c) => {
    const source = find(c.req.param('id'));
    if (!source.everyHours) throw refuse('Rien à tester : cette source passe par un fichier.');
    if (!runner.isUnlocked(source)) throw refuse('Il manque le token.');
    return c.json(await runner.test(source));
  });

  api.post('/sources/:id/run', (c) => {
    const source = find(c.req.param('id'));
    if (!runner.view(source).enabled) throw refuse('Active d’abord cette source.');
    if (runner.isBusy(source)) throw refuse('Déjà en cours.');
    void runner.run(source);
    return c.json(runner.view(source), 202);
  });

  api.put('/sources/:id/secrets', bodyLimit({ maxSize: 64 * 1024 }), async (c) => {
    const source = find(c.req.param('id'));
    const fields = source.unlock?.fields ?? [];
    if (fields.length === 0) throw refuse('Cette source n’a pas besoin de token.');
    const shape = Object.fromEntries(fields.map((f) => [f.name, z.string().trim().min(1)]));
    runner.saveSecrets(source, await body(c.req.raw, z.strictObject(shape)));
    return c.json(runner.view(source));
  });

  api.delete('/sources/:id/secrets', (c) => {
    const source = find(c.req.param('id'));
    runner.deleteSecrets(source);
    return c.json(runner.view(source));
  });

  // The file is the raw body: it goes straight to disk, whatever its size.
  api.post('/sources/:id/import', async (c) => {
    const source = find(c.req.param('id'));
    if (!source.file) throw refuse('Cette source ne se remplit pas avec un fichier.');
    if (runner.isBusy(source)) throw refuse('Déjà en cours.');
    if (!c.req.raw.body) throw new HTTPException(400, { message: 'Fichier vide.' });
    await mkdir(importDir, { recursive: true });
    const file = path.join(importDir, randomUUID());
    try {
      await pipeline(c.req.raw.body, sizeLimit(MAX_IMPORT_BYTES), createWriteStream(file));
    } catch (error) {
      await rm(file, { force: true });
      throw error;
    }
    void runner.run(source, file);
    return c.json(runner.view(source), 202);
  });

  api.all('*', () => {
    throw new HTTPException(404, { message: 'Adresse inconnue.' });
  });
  app.route('/api', api);

  // Built files have a hash in their name; the page itself must stay fresh.
  app.use(async (c, next) => {
    await next();
    const isHashed = c.res.ok && c.req.path.startsWith('/assets/');
    c.header('Cache-Control', isHashed ? 'public, max-age=31536000, immutable' : 'no-cache');
  });
  app.use(serveStatic({ root: pageDir }));
  app.get('/assets/*', (c) => c.notFound());
  app.get('*', serveStatic({ root: pageDir, path: 'index.html' }));
  return app;
}

const refuse = (message: string) => new HTTPException(409, { message });

async function body<T extends z.ZodType>(request: Request, schema: T, message = 'Demande mal remplie.'): Promise<z.output<T>> {
  const parsed = schema.safeParse(await request.json().catch(() => null));
  // The details could quote a token: say nothing more.
  if (!parsed.success) throw new HTTPException(400, { message });
  return parsed.data;
}

function sizeLimit(max: number): Transform {
  let total = 0;
  return new Transform({
    transform(chunk: Buffer, _encoding, done) {
      total += chunk.length;
      if (total > max) done(new HTTPException(413, { message: 'Fichier trop gros (1 Go au plus).' }));
      else done(null, chunk);
    },
  });
}
