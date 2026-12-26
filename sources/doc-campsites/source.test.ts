import assert from 'node:assert/strict';
import { afterEach, mock, test } from 'node:test';
import { readSource } from '../../server/reader.ts';
import { noRedaction } from '../../server/vault.ts';
import source, { type Campsite } from './source.ts';

/** An invented campsite, in the format of the real answer. */
const campsite = (assetId: number, properties: Partial<Campsite['properties']> = {}): Campsite => ({
  geometry: { coordinates: [168.5, -44.5] },
  properties: {
    assetId,
    name: 'Invented Flat Campsite',
    place: 'Invented Forest Park',
    region: 'Otago',
    introduction: 'A quiet place &amp; a river.',
    campsiteCategory: 'Standard',
    numberOfPoweredSites: 0,
    numberOfUnpoweredSites: 12,
    bookable: 'Yes',
    free: null,
    facilities: 'Toilets',
    access: 'Campervan, Car',
    dogsAllowed: 'No dogs. <a href="https://example.org">Rules</a>',
    staticLink: 'https://example.org/campsite',
    ...properties,
  },
});
const answer = (body: unknown) => async () => Response.json(body);
const { signal } = new AbortController();
const options = { secrets: {}, redact: noRedaction, signal };
const read = (limit?: number) =>
  readSource({ ...source, pauseMs: 0 }, { ...options, ...(limit && { limit }) });

afterEach(() => mock.restoreAll());

test('a campsite becomes an opportunity', async () => {
  mock.method(globalThis, 'fetch', answer({ features: [campsite(7)] }));
  const { opportunities } = await read();
  const o = opportunities[0]!;
  assert.equal(o.id, 'doc-campsites:7');
  assert.deepEqual(o.tags, ['campsite', 'van-site']);
  assert.equal(o.summary, 'A quiet place & a river.');
  assert.equal(o.place.island, 'south');
  assert.equal(o.details['Chiens'], 'No dogs. Rules');
  assert.equal(o.details['Réservable'], true);
});

test('what DOC leaves empty stays unknown', async () => {
  const bare = campsite(7, { introduction: null, access: null, facilities: null, bookable: null, dogsAllowed: null });
  mock.method(globalThis, 'fetch', answer({ features: [bare] }));
  const { opportunities } = await read();
  const o = opportunities[0]!;
  assert.deepEqual(o.price, { kind: 'unknown' });
  assert.equal(o.summary, null);
  assert.deepEqual(o.tags, ['campsite']);
  assert.ok(!('Réservable' in o.details) && !('Emplacements avec électricité' in o.details));
});

test('a campsite without a position is refused, not placed somewhere', async () => {
  mock.method(globalThis, 'fetch', answer({ features: [{ ...campsite(7), geometry: null }] }));
  const { opportunities, rejected } = await read();
  assert.equal(opportunities.length, 0);
  assert.match(rejected[0]!.reason, /^place/);
});

test('it reads page after page until a short one', async () => {
  const pages = [{ features: [campsite(1), campsite(2)] }, { features: [campsite(3)] }];
  const calls = mock.method(globalThis, 'fetch', async () => Response.json(pages.shift()));
  const items = [];
  const context = { fetch: globalThis.fetch, secrets: {}, file: '', limit: 2, signal };
  for await (const item of source.read(context)) items.push(item);
  assert.equal(items.length, 3);
  assert.match(String(calls.mock.calls[1]?.arguments[0]), /resultOffset=2/);
});

test('an error hidden in a 200 answer stops the read; an empty layer gives nothing', async () => {
  mock.method(globalThis, 'fetch', answer({ error: { code: 400, message: 'Invalid query' } }));
  await assert.rejects(read(), /Invalid query/);
  mock.restoreAll();
  mock.method(globalThis, 'fetch', answer({ features: [] }));
  assert.equal((await read()).read, 0);
});
