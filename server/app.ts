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
import { isMaintainer, MAINTAINER, type NewCode, type Person, type PersonView } from '../shared/person.ts';
import { PART_BYTES } from '../shared/streets.ts';
import { messageOf } from './reader.ts';
import type { Runner } from './runner.ts';
import { hashCode, newCode, type Sessions } from './session.ts';
import type { Store } from './store.ts';
import type { Streets } from './streets.ts';

const COOKIE = 'kairos';
const COOKIE_DAYS = 365;
const STREET_PARTS = '/api/map/streets/parts/';
const MAX_PERSONAL_BYTES = 5 * 1024 ** 2;
const MAX_MAP_BYTES = 100 * 1024 ** 2;
const MAX_IMPORT_BYTES = 1024 ** 3;

// Always the same length: the instants are compared as text.
const changedAt = z.iso.datetime({ precision: 3 });

const PERSONAL_KINDS = ['notebook', 'interests'] as const;

/** What a phone sends of each kind. */
const personalSchemas = {
  notebook: z.record(
    z.string().min(1),
    z.strictObject({ name: z.string(), favourite: z.boolean(), done: z.boolean(), note: z.string(), changedAt }),
  ),
  interests: z.record(
    z.string().min(1),
    z.strictObject({
      axes: z.array(z.strictObject({ key: z.string(), level: z.int().min(1).max(5) })),
      off: z.array(z.string()),
      changedAt,
    }),
  ),
};

/** The model of the country: see `Model` in `shared/map.ts`. */
const modelSchema = z
  .strictObject({
    vertices: z.array(z.number()).min(9),
    faces: z.array(z.int().nonnegative()).min(4),
    coasts: z.array(z.tuple([z.int().nonnegative(), z.int().nonnegative()])),
    shelves: z.array(z.array(z.array(z.number()).min(6))),
  })
  .refine(({ vertices, faces, coasts }) => {
    const count = vertices.length / 3;
    return Number.isInteger(count) && faces.length % 4 === 0
      && faces.every((value, index) => value < (index % 4 === 3 ? 7 : count))
      && coasts.every(([from, to]) => from < to && to <= count);
  });

/** The file of the map: see ADR 0016 and ADR 0018. */
const mapSchema = z.strictObject({
  tiles: z
    .record(z.string().regex(/^\d+\/\d+\/\d+$/), z.base64().min(1))
    // An empty map would erase a good one.
    .refine((tiles) => Object.keys(tiles).length > 0),
  tracks: z.record(z.string().min(1), z.array(z.string().regex(/^[?-~]+$/)).min(1)),
  model: modelSchema.optional(),
});

const mapLimit = bodyLimit({
  maxSize: MAX_MAP_BYTES,
  onError: () => {
    throw new HTTPException(413, { message: 'Fichier trop gros (100 Mo au plus).' });
  },
});

/** Which bytes of the streets a phone asks for. */
const partSchema = z.object({ from: z.coerce.number().int().nonnegative(), length: z.coerce.number().int().min(1).max(PART_BYTES) });

interface Parts {
  store: Store;
  streets: Streets;
  runner: Runner;
  sessions: Sessions;
  importDir: string;
  pageDir: string;
}

/** The web server: the API, then the page. */
export function createApp({ store, streets, runner, sessions, importDir, pageDir }: Parts): Hono {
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

  const api = new Hono<{ Variables: { person: Person } }>();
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
    // The browser may keep the answer, but must ask again each time. The bytes of a version never change.
    const isForever = c.res.ok && c.req.path.startsWith(STREET_PARTS);
    c.header('Cache-Control', isForever ? 'private, max-age=604800, immutable' : 'private, no-cache');
  });

  api.post('/session', bodyLimit({ maxSize: 1024 }), async (c) => {
    const { code } = await body(c.req.raw, z.object({ code: z.string() }));
    const session = sessions.open(code);
    if (session === 'locked') throw new HTTPException(429, { message: 'Trop d’essais. Réessaie dans 15 minutes.' });
    if (session === null) throw new HTTPException(401, { message: 'Ce code n’est pas le bon.' });
    setCookie(c, COOKIE, session.cookie, {
      httpOnly: true,
      secure: true,
      sameSite: 'Strict',
      path: '/',
      maxAge: COOKIE_DAYS * 86_400,
    });
    return c.json(session.person);
  });

  // Everything below needs a personal code.
  api.use(async (c, next) => {
    const person = sessions.who(getCookie(c, COOKIE));
    if (!person) throw new HTTPException(401, { message: 'Code personnel demandé.' });
    c.set('person', person);
    await next();
  });

  api.get('/session', (c) => c.json(c.get('person')));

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

  for (const part of ['tiles', 'tracks', 'model'] as const) {
    api.get(`/map/${part}`, etag(), (c) => c.body(store.mapJson(part), 200, { 'Content-Type': 'application/json' }));
  }

  api.get('/map/streets/file', etag(), (c) => c.json(streets.state.file ? [streets.state.file] : []));
  api.get('/map/streets/parts/:version', async (c) => {
    const asked = partSchema.safeParse(c.req.query());
    if (!asked.success) throw new HTTPException(400, { message: 'Demande mal remplie.' });
    const bytes = await streets.read(c.req.param('version'), asked.data.from, asked.data.length);
    if (!bytes) throw new HTTPException(404, { message: 'Ces rues ont été remplacées par de plus récentes.' });
    return c.body(bytes, 200, { 'Content-Type': 'application/octet-stream' });
  });

  for (const kind of PERSONAL_KINDS) {
    // One exchange in both directions: the phone sends all it keeps, and gets everything back.
    api.post(`/personal/:person/${kind}`, bodyLimit({ maxSize: MAX_PERSONAL_BYTES }), async (c) => {
      const { id } = c.get('person');
      // Another code was entered since this page opened: do not mix what two people keep.
      if (c.req.param('person') !== id) throw refuse('Un autre code a été saisi sur ce téléphone.');
      store.mergePersonal(id, kind, await body(c.req.raw, personalSchemas[kind]));
      return c.json(store.personal(id, kind));
    });
  }

  api.get('/failing-sources', (c) => c.json(runner.views().filter((source) => source.lastError).map((source) => source.title ?? source.name)));

  // Everything below is for the admins only, the maintainer being one.
  api.use(async (c, next) => {
    if (!c.get('person').isAdmin) throw new HTTPException(403, { message: 'Réservé aux admins.' });
    await next();
  });

  api.get('/map', (c) => c.json(store.map()));
  api.post('/map', mapLimit, async (c) => {
    const { tiles, tracks, model } = await body(c.req.raw, mapSchema, 'Ce fichier n’est pas une carte Kairos.');
    store.saveMap(
      new Date().toISOString(),
      Object.entries(tiles),
      Object.entries(tracks).map(([id, lines]) => ({ id, lines })),
      model ?? null,
    );
    return c.json(store.map());
  });

  api.get('/map/streets', (c) => c.json(streets.state));
  api.post('/map/streets', (c) => {
    if (!streets.start()) throw refuse('Déjà en cours.');
    return c.json(streets.state, 202);
  });

  const findPerson = (id: string): PersonView => {
    const person = store.people().find((one) => one.id === id);
    if (!person) throw new HTTPException(404, { message: 'Personne inconnue.' });
    return person;
  };
  // Nobody can lose their own access or right by a slip: another admin, or the maintainer's code, does it.
  api.on(['POST', 'PUT', 'DELETE'], ['/people/:id', '/people/:id/*'], async (c, next) => {
    if (c.req.param('id') === c.get('person').id) throw refuse('Tu ne peux pas changer ta propre ligne.');
    await next();
  });
  const giveCode = (id: string): NewCode => {
    const code = newCode();
    store.setCodeHash(id, hashCode(code));
    return { person: findPerson(id), code };
  };

  api.get('/people', (c) => c.json(store.people()));

  api.post('/people', bodyLimit({ maxSize: 1024 }), async (c) => {
    const { name } = await body(c.req.raw, z.object({ name: z.string().trim().min(1).max(40) }));
    const id = randomUUID();
    store.addPerson({ id, name });
    return c.json(giveCode(id), 201);
  });

  api.post('/people/:id/code', (c) => c.json(giveCode(findPerson(c.req.param('id')).id)));

  api.delete('/people/:id/code', (c) => {
    const { id } = findPerson(c.req.param('id'));
    store.setCodeHash(id, null);
    return c.json(findPerson(id));
  });

  api.put('/people/:id/admin', async (c) => {
    const { id } = findPerson(c.req.param('id'));
    const { isAdmin } = await body(c.req.raw, z.object({ isAdmin: z.boolean() }));
    store.setAdmin(id, isAdmin);
    return c.json(findPerson(id));
  });

  // For the maintainer who goes on under their own name. Only a copy: nothing newer is replaced.
  api.post('/people/:id/personal', (c) => {
    if (!isMaintainer(c.get('person'))) throw new HTTPException(403, { message: 'Réservé au code du mainteneur.' });
    const { id } = findPerson(c.req.param('id'));
    for (const kind of PERSONAL_KINDS) store.mergePersonal(id, kind, store.personal(MAINTAINER.id, kind));
    return c.body(null, 204);
  });

  api.delete('/people/:id', (c) => {
    const { id, hasCode } = findPerson(c.req.param('id'));
    if (hasCode) throw refuse('Retire d’abord son code.');
    store.deletePerson(id);
    return c.body(null, 204);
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

  // For a site that asks to leave. The phones follow at their next check.
  api.delete('/sources/:id/opportunities', (c) => {
    const source = find(c.req.param('id'));
    if (runner.view(source).enabled) throw refuse('Désactive d’abord cette source.');
    if (runner.isBusy(source)) throw refuse('Une récupération est en cours. Réessaie dans quelques minutes.');
    store.eraseData(source.id);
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
