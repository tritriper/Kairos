import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, before, mock, test } from 'node:test';
import { setImmediate } from 'node:timers/promises';
import type { Hono } from 'hono';
import type { NewCode } from '../shared/person.ts';
import { exampleDraft, exampleSource, exampleUnlock } from '../sources/example.ts';
import opportunityFile from '../sources/opportunity-file/source.ts';
import { createApp } from './app.ts';
import { Runner } from './runner.ts';
import { Sessions } from './session.ts';
import { Store } from './store.ts';
import { Streets } from './streets.ts';

const CODE = 'an-invented-code';
let folder: string;
before(async () => {
  mock.method(console, 'log', () => undefined);
  folder = await mkdtemp(path.join(tmpdir(), 'kairos-'));
});
after(() => rm(folder, { recursive: true }));

function setUp(...sources: Parameters<typeof exampleSource>[0][]) {
  const key = randomBytes(32);
  const store = new Store(null);
  const runner = new Runner(store, [...sources.map(exampleSource), opportunityFile], key);
  const importDir = path.join(folder, 'imports');
  const streets = new Streets(path.join(folder, 'data'));
  const app = createApp({ store, streets, runner, sessions: new Sessions(key, CODE, store), importDir, pageDir: folder });
  return { app, runner, store, streets, importDir };
}

const FOR_THE_ADMINS: [string, string][] = [
  ['GET', '/api/people'],
  ['POST', '/api/people'],
  ['POST', '/api/people/:id/code'],
  ['DELETE', '/api/people/:id/code'],
  ['DELETE', '/api/people/:id'],
  ['PUT', '/api/people/:id/admin'],
  ['POST', '/api/people/:id/personal'],
  ['GET', '/api/map'],
  ['POST', '/api/map'],
  ['GET', '/api/map/streets'],
  ['POST', '/api/map/streets'],
  ['GET', '/api/sources'],
  ['PUT', '/api/sources/example/enabled'],
  ['POST', '/api/sources/example/test'],
  ['POST', '/api/sources/example/run'],
  ['PUT', '/api/sources/example/secrets'],
  ['DELETE', '/api/sources/example/secrets'],
  ['DELETE', '/api/sources/example/opportunities'],
  ['POST', '/api/sources/opportunity-file/import'],
];

const json = (method: string, body?: unknown, headers = {}): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json', ...headers },
  ...(body !== undefined && { body: JSON.stringify(body) }),
});

async function logIn(app: Hono, code = CODE) {
  const answer = await app.request('/api/session', json('POST', { code }));
  const cookie = answer.headers.get('set-cookie')!;
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /Secure/);
  assert.match(cookie, /SameSite=Strict/);
  return { Cookie: cookie.split(';')[0]! };
}

/** Someone added by the maintainer, already in. */
async function addPerson(app: Hono, maintainer: Record<string, string>, name: string) {
  const answer = await app.request('/api/people', json('POST', { name }, maintainer));
  const { person, code } = (await answer.json()) as NewCode;
  return { id: person.id, code, headers: await logIn(app, code) };
}

test('nothing can be read or changed without a personal code', async () => {
  const { app } = setUp({});
  const calls: [string, string][] = [
    ['GET', '/api/opportunities'],
    ['GET', '/api/places'],
    ['GET', '/api/map/tiles'],
    ['GET', '/api/map/tracks'],
    ['GET', '/api/map/model'],
    ['GET', '/api/map/streets/file'],
    ['GET', '/api/map/streets/parts/1'],
    ['GET', '/api/session'],
    ['POST', '/api/personal/maintainer/notebook'],
    ['POST', '/api/personal/maintainer/interests'],
    ['GET', '/api/failing-sources'],
    ...FOR_THE_ADMINS,
  ];
  for (const [method, url] of calls) {
    assert.equal((await app.request(url, { method })).status, 401, url);
    assert.equal((await app.request(url, { method, headers: { Cookie: 'kairos=wrong' } })).status, 401, url);
  }
});

test('everyone reads the opportunities, only the admins open Sources and Personnes', async () => {
  const { app, store } = setUp({});
  const guest = await addPerson(app, await logIn(app), 'Kiri');
  for (const url of ['/api/opportunities', '/api/map/tiles', '/api/map/tracks', '/api/map/model', '/api/failing-sources']) {
    assert.equal((await app.request(url, { headers: guest.headers })).status, 200, url);
  }
  for (const [method, url] of FOR_THE_ADMINS) {
    assert.equal((await app.request(url.replace(':id', guest.id), { method, headers: guest.headers })).status, 403, url);
  }
  assert.deepEqual(store.people(), [{ id: guest.id, name: 'Kiri', isAdmin: false, hasCode: true }]);
});

test('too many wrong codes close the door for a while, even to the right one', async () => {
  const { app } = setUp();
  for (let i = 0; i < 10; i += 1) {
    assert.equal((await app.request('/api/session', json('POST', { code: 'wrong' }))).status, 401);
  }
  assert.equal((await app.request('/api/session', json('POST', { code: CODE }))).status, 429);
});

test('a request sent by another site is refused', async () => {
  const { app } = setUp({});
  const headers = { ...(await logIn(app)), 'Sec-Fetch-Site': 'same-site' };
  const answer = await app.request('/api/sources/example/enabled', json('PUT', { enabled: true }, headers));
  assert.equal(answer.status, 403);
});

test('a source without its token cannot be enabled, and the token is never sent back', async () => {
  const { app } = setUp({ status: 'locked', unlock: exampleUnlock });
  const cookie = await logIn(app);
  const enable = () => app.request('/api/sources/example/enabled', json('PUT', { enabled: true }, cookie));
  assert.equal((await enable()).status, 409);
  const values = { user: 'kiwi-user', token: 'invented-token' };
  const saved = await app.request('/api/sources/example/secrets', json('PUT', values, cookie));
  assert.equal(saved.status, 200);
  assert.equal((await enable()).status, 200);
  const page = (await saved.text()) + (await (await app.request('/api/sources', { headers: cookie })).text());
  assert.ok(!page.includes('invented-token') && !page.includes('kiwi-user'));
});

test('a source turned off can take its data away, its token stays', async () => {
  const { app, runner } = setUp({ status: 'locked', unlock: exampleUnlock });
  const headers = await logIn(app);
  const enable = (enabled: boolean) => app.request('/api/sources/example/enabled', json('PUT', { enabled }, headers));
  const erase = () => app.request('/api/sources/example/opportunities', { method: 'DELETE', headers });
  await app.request('/api/sources/example/secrets', json('PUT', { user: 'kiwi', token: 'invented' }, headers));
  await enable(true);
  assert.equal((await erase()).status, 409);
  const source = runner.find('example')!;
  while (runner.isBusy(source)) await setImmediate();
  assert.equal(runner.view(source).count, 2);

  await enable(false);
  const { count, unlocked, lastSuccessAt } = await (await erase()).json();
  assert.deepEqual({ count, unlocked, lastSuccessAt }, { count: 0, unlocked: true, lastSuccessAt: null });
  assert.deepEqual(await (await app.request('/api/opportunities', { headers })).json(), []);
});

test('an imported file fills the site, and is deleted', async () => {
  const { app, runner, importDir } = setUp();
  const cookie = await logIn(app);
  const answer = await app.request('/api/sources/opportunity-file/import', {
    method: 'POST',
    headers: { ...cookie, 'Content-Type': 'application/octet-stream' },
    body: JSON.stringify([exampleDraft('1', { site: 'Autre site' })]),
  });
  assert.equal(answer.status, 202);
  while (runner.isBusy(opportunityFile)) await setImmediate();
  assert.deepEqual(await readdir(importDir), []);
  const list = await (await app.request('/api/opportunities', { headers: cookie })).json();
  assert.equal(list[0].source.site, 'Autre site');
});

test('the place names are given, or the reason why not', async () => {
  const { app, store } = setUp();
  const cookie = await logIn(app);
  const fetch = mock.method(globalThis, 'fetch', async () => Response.json({ error: { message: 'en panne' } }));
  const failed = await app.request('/api/places', { headers: cookie });
  fetch.mock.restore();
  assert.equal(failed.status, 503);
  assert.match((await failed.json()).error, /Liste des lieux indisponible : en panne/);

  const places = [{ name: 'Taupō', kind: 'Town', isFormer: false, districts: ['Taupo District'], lat: -38.7, lon: 176.1 }];
  store.savePlaceNames(new Date().toISOString(), places);
  const answer = await app.request('/api/places', { headers: cookie });
  assert.deepEqual(await answer.json(), places);
  const again = await app.request('/api/places', { headers: { ...cookie, 'If-None-Match': answer.headers.get('etag')! } });
  assert.equal(again.status, 304);
});

test('an imported map replaces the previous one, and an unreadable file changes nothing', async () => {
  const { app } = setUp();
  const headers = await logIn(app);
  const read = async (url: string) => (await app.request(url, { headers })).json();
  assert.deepEqual(await read('/api/map'), { importedAt: null, tiles: 0, tracks: 0, hasModel: false });
  assert.deepEqual(await read('/api/map/tiles'), []);

  const send = (body: unknown) => app.request('/api/map', json('POST', body, headers));
  await send({ tiles: { '5/31/19': 'AAAA', '5/31/20': 'AAAA' }, tracks: {} });
  const answer = await send({ tiles: { '5/30/20': 'UklG' }, tracks: { 'example:lake': ['_p~iF~ps|U?'] } });
  const summary = await answer.json();
  assert.deepEqual({ ...summary, importedAt: '' }, { importedAt: '', tiles: 1, tracks: 1, hasModel: false });

  for (const wrong of [[], { tiles: {}, tracks: {} }, { tiles: { '5/1/1': 'AAAA' } }, { tiles: { '../x': 'AAAA' }, tracks: {} }, { tiles: { '5/1/1': '"' }, tracks: {} }]) {
    const refused = await send(wrong);
    assert.equal(refused.status, 400);
    assert.match((await refused.json()).error, /pas une carte/);
  }
  const big = await app.request('/api/map', { method: 'POST', headers: { ...headers, 'Content-Length': String(1024 ** 3) }, body: '{}' });
  assert.equal(big.status, 413);
  assert.match((await big.json()).error, /trop gros/);
  assert.deepEqual(await read('/api/map'), summary);
  assert.deepEqual(await read('/api/map/tiles'), [['5/30/20', 'UklG']]);
  assert.deepEqual(await read('/api/map/tracks'), [{ id: 'example:lake', lines: ['_p~iF~ps|U?'] }]);
});

test('a map may bring the model of the country, and one that refers to what is not there is refused', async () => {
  const { app } = setUp();
  const headers = await logIn(app);
  const model = { vertices: [0, 0, 0, 1, 0, 0, 0, 1, 1], faces: [0, 1, 2, 3], coasts: [[0, 3]], shelves: [[[0, 0, 1, 0, 0, 1]]] };
  const send = (part: object) =>
    app.request('/api/map', json('POST', { tiles: { '5/30/20': 'UklG' }, tracks: {}, model: { ...model, ...part } }, headers));
  assert.equal((await (await send({})).json()).hasModel, true);
  for (const wrong of [{ faces: [0, 1, 3, 3] }, { faces: [0, 1, 2, 7] }, { faces: [0, 1, 2] }, { coasts: [[0, 4]] }, { vertices: [0, 0, 0, 1, 0, 0, 0, 1, 1, 2] }]) {
    assert.equal((await send(wrong)).status, 400, JSON.stringify(wrong));
  }
  assert.deepEqual(await (await app.request('/api/map/model', { headers })).json(), [model]);
});

const entry = (note: string, second: number) => ({
  name: 'Lake walk', favourite: false, done: false, note, changedAt: `2030-01-01T00:00:0${second}.000Z`,
});

test('the notebook keeps the latest change of each entry, whatever the order they come in', async () => {
  const { app } = setUp();
  const headers = await logIn(app);
  const send = (body: unknown) => app.request('/api/personal/maintainer/notebook', json('POST', body, headers));
  await send({ 'example:lake': entry('new', 2) });
  const answer = await send({ 'example:lake': entry('old', 1), 'example:beach': entry('other', 1) });
  assert.deepEqual(await answer.json(), { 'example:lake': entry('new', 2), 'example:beach': entry('other', 1) });
  assert.equal((await send({ 'example:lake': { ...entry('?', 3), changedAt: 'tomorrow' } })).status, 400);
  assert.equal(Object.keys(await (await send({})).json()).length, 2);
});

const radar = (level: number, second = 1) => ({
  radar: { axes: [{ key: 'walk', level }], off: [], changedAt: `2030-01-01T00:00:0${second}.000Z` },
});

test('two people each have their favourites and their radar', async () => {
  const { app } = setUp();
  const maintainer = { id: 'maintainer', headers: await logIn(app) };
  const guest = await addPerson(app, maintainer.headers, 'Kiri');
  const send = async ({ id, headers }: typeof maintainer, kind: string, body: unknown) =>
    (await app.request(`/api/personal/${id}/${kind}`, json('POST', body, headers))).json();
  await send(maintainer, 'notebook', { 'example:lake': entry('mine', 1) });
  await send(maintainer, 'interests', radar(5));
  assert.deepEqual(await send(guest, 'notebook', { 'example:lake': entry('hers', 2) }), { 'example:lake': entry('hers', 2) });
  assert.deepEqual(await send(guest, 'interests', {}), {});
  assert.deepEqual(await send(guest, 'interests', radar(1)), radar(1));
  assert.deepEqual(await send(maintainer, 'notebook', {}), { 'example:lake': entry('mine', 1) });
  assert.deepEqual(await send(maintainer, 'interests', {}), radar(5));
});

test('a page still open for someone else does not mix what they keep', async () => {
  const { app, store } = setUp();
  const guest = await addPerson(app, await logIn(app), 'Kiri');
  const mixed = { 'example:lake': entry('mine', 1) };
  const answer = await app.request('/api/personal/maintainer/notebook', json('POST', mixed, guest.headers));
  assert.equal(answer.status, 409);
  assert.deepEqual([store.personal(guest.id, 'notebook'), store.personal('maintainer', 'notebook')], [{}, {}]);
});

const setAdmin = (app: Hono, headers: Record<string, string>, id: string, isAdmin: boolean) =>
  app.request(`/api/people/${id}/admin`, json('PUT', { isAdmin }, headers));

test('an admin runs the site with their own code, until the right is taken back', async () => {
  const { app } = setUp({});
  const maintainer = await logIn(app);
  const guest = await addPerson(app, maintainer, 'Kiri');
  const read = async (url: string) => (await app.request(url, { headers: guest.headers })).status;
  const all = async () => [await read('/api/sources'), await read('/api/people'), await read('/api/map')];

  assert.equal((await (await setAdmin(app, maintainer, guest.id, true)).json()).isAdmin, true);
  assert.deepEqual(await all(), [200, 200, 200]);
  assert.equal((await (await app.request('/api/session', { headers: guest.headers })).json()).isAdmin, true);
  const other = await addPerson(app, guest.headers, 'Ari');
  assert.equal((await setAdmin(app, guest.headers, other.id, true)).status, 200);

  assert.equal((await setAdmin(app, other.headers, guest.id, false)).status, 200);
  assert.deepEqual(await all(), [403, 403, 403]);
  assert.equal((await setAdmin(app, guest.headers, guest.id, true)).status, 403);
});

test('an admin cannot lose their own code or right by a slip', async () => {
  const { app, store } = setUp();
  const maintainer = await logIn(app);
  const guest = await addPerson(app, maintainer, 'Kiri');
  await setAdmin(app, maintainer, guest.id, true);
  const calls: [string, string][] = [['POST', '/code'], ['DELETE', '/code'], ['DELETE', ''], ['PUT', '/admin']];
  for (const [method, end] of calls) {
    const answer = await app.request(`/api/people/${guest.id}${end}`, json(method, { isAdmin: false }, guest.headers));
    assert.equal(answer.status, 409, `${method} ${end}`);
  }
  assert.deepEqual(store.people(), [{ id: guest.id, name: 'Kiri', isAdmin: true, hasCode: true }]);
  assert.equal((await app.request('/api/session', { headers: guest.headers })).status, 200);
});

test('the maintainer copies what they keep to someone, and nothing newer is lost', async () => {
  const { app, store } = setUp();
  const maintainer = await logIn(app);
  const guest = await addPerson(app, maintainer, 'Kiri');
  await setAdmin(app, maintainer, guest.id, true);
  const mine = { 'example:lake': entry('mine', 1), 'example:beach': entry('mine', 1) };
  store.mergePersonal('maintainer', 'notebook', mine);
  store.mergePersonal('maintainer', 'interests', radar(5));
  store.mergePersonal(guest.id, 'notebook', { 'example:lake': entry('hers', 2) });

  const copy = (headers: Record<string, string>, id: string) => app.request(`/api/people/${id}/personal`, { method: 'POST', headers });
  const other = await addPerson(app, maintainer, 'Ari');
  assert.equal((await copy(guest.headers, other.id)).status, 403);
  assert.deepEqual(store.personal(other.id, 'notebook'), {});

  assert.equal((await copy(maintainer, guest.id)).status, 204);
  assert.deepEqual(store.personal(guest.id, 'notebook'), { 'example:lake': entry('hers', 2), 'example:beach': entry('mine', 1) });
  assert.deepEqual(store.personal(guest.id, 'interests'), radar(5));
  assert.deepEqual(store.personal('maintainer', 'notebook'), mine);
});

test('a code taken back closes the door at once, and a new one gives everything back', async () => {
  const { app, store } = setUp();
  const maintainer = await logIn(app);
  const guest = await addPerson(app, maintainer, 'Kiri');
  const other = await addPerson(app, maintainer, 'Ari');
  const who = async (headers: Record<string, string>) => (await app.request('/api/session', { headers })).status;
  await app.request(`/api/personal/${guest.id}/notebook`, json('POST', { 'example:lake': entry('hers', 1) }, guest.headers));

  await app.request(`/api/people/${guest.id}/code`, { method: 'DELETE', headers: maintainer });
  assert.deepEqual([await who(guest.headers), await who(other.headers), await who(maintainer)], [401, 200, 200]);
  assert.equal((await app.request('/api/session', json('POST', { code: guest.code }))).status, 401);

  const given = await app.request(`/api/people/${guest.id}/code`, { method: 'POST', headers: maintainer });
  const { code } = (await given.json()) as NewCode;
  const back = await logIn(app, code);
  assert.deepEqual([await who(guest.headers), await who(back)], [401, 200]);
  assert.deepEqual(store.personal(guest.id, 'notebook'), { 'example:lake': entry('hers', 1) });
});

test('erasing someone needs their code taken back first, and leaves nothing', async () => {
  const { app, store } = setUp();
  const maintainer = await logIn(app);
  const guest = await addPerson(app, maintainer, 'Kiri');
  store.mergePersonal(guest.id, 'interests', radar(5));
  store.mergePersonal('maintainer', 'interests', radar(5));
  const erase = () => app.request(`/api/people/${guest.id}`, { method: 'DELETE', headers: maintainer });
  assert.equal((await erase()).status, 409);
  store.setCodeHash(guest.id, null);
  assert.equal((await erase()).status, 204);
  assert.deepEqual([store.people(), store.personal(guest.id, 'interests')], [[], {}]);
  assert.deepEqual(store.personal('maintainer', 'interests'), radar(5));
});

test('a new version of the page is seen at once', async () => {
  await writeFile(path.join(folder, 'index.html'), '<title>Kairos</title>');
  const answer = await setUp().app.request('/sources');
  assert.equal(answer.status, 200);
  assert.equal(answer.headers.get('cache-control'), 'no-cache');
});

test('search engines are told to stay away', async () => {
  const { app } = setUp();
  const answer = await app.request('/robots.txt');
  assert.match(await answer.text(), /Disallow: \//);
  assert.match(answer.headers.get('x-robots-tag') ?? '', /noindex/);
});

test('the streets are given by parts, and only the maintainer fetches them', async () => {
  const { app, streets } = setUp({});
  const headers = await logIn(app);
  const read = async (url: string) => app.request(`/api/map/streets${url}`, { headers });
  assert.deepEqual(await (await read('/file')).json(), []);
  assert.deepEqual(await (await read('')).json(), { file: null, progress: null, error: null });

  mock.getter(streets, 'state', () => ({ file: { version: 'v1', size: 3 }, progress: null, error: null }));
  mock.method(streets, 'read', async (version: string) => (version === 'v1' ? new Uint8Array([1, 2, 3]) : null));
  assert.deepEqual(await (await read('/file')).json(), [{ version: 'v1', size: 3 }]);
  const part = await read('/parts/v1?from=0&length=4194304');
  assert.deepEqual([...new Uint8Array(await part.arrayBuffer())], [1, 2, 3]);
  assert.match(part.headers.get('Cache-Control')!, /immutable/);
  assert.equal((await read('/parts/v0?from=0&length=10')).status, 404);
  for (const query of ['', '?from=0', '?from=-1&length=1', '?from=0&length=99999999']) {
    assert.equal((await read(`/parts/v1${query}`)).status, 400, query);
  }

  const start = mock.method(streets, 'start', () => true);
  assert.equal((await app.request('/api/map/streets', json('POST', undefined, headers))).status, 202);
  start.mock.mockImplementation(() => false);
  assert.equal((await app.request('/api/map/streets', json('POST', undefined, headers))).status, 409);
});
