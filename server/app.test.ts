import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, before, mock, test } from 'node:test';
import { setImmediate } from 'node:timers/promises';
import type { Hono } from 'hono';
import { exampleDraft, exampleSource, exampleUnlock } from '../sources/example.ts';
import opportunityFile from '../sources/opportunity-file/source.ts';
import { createApp } from './app.ts';
import { Runner } from './runner.ts';
import { Sessions } from './session.ts';
import { Store } from './store.ts';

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
  const app = createApp({ store, runner, sessions: new Sessions(key, CODE), importDir, pageDir: folder });
  return { app, runner, store, importDir };
}

const json = (method: string, body?: unknown, headers = {}): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json', ...headers },
  ...(body !== undefined && { body: JSON.stringify(body) }),
});

async function logIn(app: Hono) {
  const answer = await app.request('/api/session', json('POST', { code: CODE }));
  const cookie = answer.headers.get('set-cookie')!;
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /Secure/);
  assert.match(cookie, /SameSite=Strict/);
  return { Cookie: cookie.split(';')[0]! };
}

test('nothing can be read or changed without a personal code', async () => {
  const { app } = setUp({});
  const calls: [string, string][] = [
    ['GET', '/api/opportunities'],
    ['GET', '/api/places'],
    ['GET', '/api/map'],
    ['GET', '/api/map/tiles'],
    ['GET', '/api/map/tracks'],
    ['POST', '/api/map'],
    ['POST', '/api/notebook'],
    ['GET', '/api/sources'],
    ['PUT', '/api/sources/example/enabled'],
    ['POST', '/api/sources/example/test'],
    ['POST', '/api/sources/example/run'],
    ['PUT', '/api/sources/example/secrets'],
    ['DELETE', '/api/sources/example/secrets'],
    ['POST', '/api/sources/opportunity-file/import'],
  ];
  for (const [method, url] of calls) {
    assert.equal((await app.request(url, { method })).status, 401, url);
    assert.equal((await app.request(url, { method, headers: { Cookie: 'kairos=wrong' } })).status, 401, url);
  }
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
  assert.deepEqual(await read('/api/map'), { importedAt: null, tiles: 0, tracks: 0 });
  assert.deepEqual(await read('/api/map/tiles'), []);

  const send = (body: unknown) => app.request('/api/map', json('POST', body, headers));
  await send({ tiles: { '5/31/19': 'AAAA', '5/31/20': 'AAAA' }, tracks: {} });
  const answer = await send({ tiles: { '5/30/20': 'UklG' }, tracks: { 'example:lake': ['_p~iF~ps|U?'] } });
  const summary = await answer.json();
  assert.deepEqual({ ...summary, importedAt: '' }, { importedAt: '', tiles: 1, tracks: 1 });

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

const entry = (note: string, second: number) => ({
  name: 'Lake walk', favourite: false, done: false, note, changedAt: `2030-01-01T00:00:0${second}.000Z`,
});

test('the notebook keeps the latest change of each entry, whatever the order they come in', async () => {
  const { app } = setUp();
  const headers = await logIn(app);
  const send = (body: unknown) => app.request('/api/notebook', json('POST', body, headers));
  await send({ 'example:lake': entry('new', 2) });
  const answer = await send({ 'example:lake': entry('old', 1), 'example:beach': entry('other', 1) });
  assert.deepEqual(await answer.json(), { 'example:lake': entry('new', 2), 'example:beach': entry('other', 1) });
  assert.equal((await send({ 'example:lake': { ...entry('?', 3), changedAt: 'tomorrow' } })).status, 400);
  assert.equal(Object.keys(await (await send({})).json()).length, 2);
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
