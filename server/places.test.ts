import assert from 'node:assert/strict';
import { beforeEach, mock, test } from 'node:test';
import { setImmediate } from 'node:timers/promises';
import { Places } from './places.ts';
import { Store } from './store.ts';

const DAY_MS = 86_400_000;
const NOW = Date.parse('2030-01-01T00:00:00Z');

beforeEach(() => void mock.method(console, 'error', () => undefined));

const feature = (name: string, coordinates: [number, number] | null = [170, -45]) => ({
  geometry: coordinates && { coordinates },
  properties: { name, feat_type: 'Town', status: 'Official Approved', territorial_authority: 'Mairie District' },
});

/** Answers like the ArcGIS layer, two names at a time. */
const layer = (all: unknown[], count = all.length) =>
  mock.fn(async (url: string | URL) => {
    const query = new URL(url).searchParams;
    if (query.has('returnCountOnly')) return Response.json({ count });
    const offset = Number(query.get('resultOffset'));
    return Response.json({ features: all.slice(offset, offset + 2) });
  });
const refuses = async () => Response.json({ error: { message: 'Invalid query' } });
const broken = mock.fn(async () => {
  throw new Error('en panne');
});

test('the whole list is read page after page, then kept across restarts', async () => {
  const store = new Store(null);
  const fetch = layer([feature('Un'), feature('Sans position', null), feature('Trois')]);
  const finder = await new Places(store).finder(fetch, NOW);
  assert.equal(typeof finder.find('Trois'), 'object');
  assert.equal(typeof finder.find('Sans position'), 'string');
  assert.equal(fetch.mock.callCount(), 3);

  const later = await new Places(store).finder(broken, NOW + 29 * DAY_MS);
  assert.deepEqual(later.find('Un'), finder.find('Un'));
  assert.equal(broken.mock.callCount(), 0);
});

test('a list cut short is not kept', async () => {
  const store = new Store(null);
  await assert.rejects(new Places(store).finder(layer([feature('Un')], 5), NOW), /1 lieux reçus sur 5/);
  assert.equal(store.placeNames(), null);
});

test('an error of the site is reported as such', async () => {
  await assert.rejects(new Places(new Store(null)).finder(refuses, NOW), /Liste des lieux indisponible : Invalid query/);
});

test('after a month the list is read again; the old one stays when that fails', async () => {
  const places = new Places(new Store(null));
  await places.finder(layer([feature('Ancien')]), NOW);
  const fails = mock.fn(broken);
  const old = await places.finder(fails, NOW + 31 * DAY_MS);
  assert.equal(typeof old.find('Ancien'), 'object');
  await places.finder(fails, NOW + 31.5 * DAY_MS);
  assert.equal(fails.mock.callCount(), 1);
  const fresh = await places.finder(layer([feature('Nouveau')]), NOW + 33 * DAY_MS);
  assert.equal(typeof fresh.find('Nouveau'), 'object');
  assert.equal(typeof fresh.find('Ancien'), 'string');
});

test('the page gets the old list at once, and the new one next time', async () => {
  const places = new Places(new Store(null));
  const names = async (fetch: Parameters<Places['list']>[0], now: number) => (await places.list(fetch, now)).map(({ name }) => name);
  assert.deepEqual(await names(layer([feature('Ancien')]), NOW), ['Ancien']);
  assert.deepEqual(await names(layer([feature('Nouveau')]), NOW + 31 * DAY_MS), ['Ancien']);
  await setImmediate();
  assert.deepEqual(await names(broken, NOW + 32 * DAY_MS), ['Nouveau']);
});
