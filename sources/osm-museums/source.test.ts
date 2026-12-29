import assert from 'node:assert/strict';
import { afterEach, mock, test } from 'node:test';
import { PlaceFinder } from '../../server/place-finder.ts';
import { readSource } from '../../server/reader.ts';
import { noRedaction } from '../../server/vault.ts';
import source, { type MapObject } from './source.ts';

const { signal } = new AbortController();
const places = {
  finder: async () => new PlaceFinder([{ name: 'Taupō', kind: 'Town', isFormer: false, districts: [], lat: -38.7, lon: 176.1 }]),
};

/** An invented museum, in the format of the answer. */
const object = (id: number, tags: Record<string, string>, coordinates: [number, number] = [176.1, -38.7]): MapObject => ({
  geometry: { coordinates },
  properties: { osm_type: 'W', osm_id: id, tags: { tourism: 'museum', ...tags } },
});

async function read(answer: unknown) {
  const call = mock.method(globalThis, 'fetch', async () => Response.json(answer));
  const result = await readSource({ ...source, pauseMs: 0 }, { secrets: {}, redact: noRedaction, places, signal });
  assert.equal(call.mock.callCount(), 1);
  return result;
}
afterEach(() => mock.restoreAll());

test('an object of the map becomes a museum', async () => {
  const { opportunities: [o] } = await read({ features: [object(1, {
    name: 'Invented Museum', museum: 'local;art;tea', fee: 'yes', wheelchair: 'limited', 'addr:city': 'Tokaanu',
    opening_hours: 'Mo-Su 09:15-15:45; Dec 25 off', website: 'https://invented.example/; https://other.example/',
  })] });
  assert.equal(o!.id, 'osm-museums:way-1');
  assert.equal(o!.source.url, 'https://www.openstreetmap.org/way/1');
  assert.equal(o!.officialUrl, 'https://invented.example/');
  assert.deepEqual(o!.time, { kind: 'recurring', hours: 'Mo-Su 09:15-15:45; Dec 25 off' });
  assert.deepEqual(o!.price, { kind: 'paid', min: null, max: null });
  assert.deepEqual([o!.place.name, o!.place.exact], ['Tokaanu', true]);
  assert.deepEqual(o!.details, { Genre: 'Histoire locale, Art', 'Fauteuil roulant': 'En partie accessible' });
});

test('what nobody wrote on the map stays unknown, the town comes from the position', async () => {
  const { opportunities: [o] } = await read({ features: [object(1, { name: 'Invented Museum' })] });
  assert.deepEqual([o!.time, o!.price, o!.officialUrl, o!.details], [{ kind: 'recurring', hours: null }, { kind: 'unknown' }, null, {}]);
  assert.equal(o!.place.name, 'Taupō');
});

test('art shops and nameless objects are left out', async () => {
  const { read: count, rejected } = await read({ features: [
    object(1, { name: 'Invented Museum' }), object(2, {}),
    object(3, { name: 'Shop', tourism: 'gallery' }), object(4, { name: 'City Gallery', tourism: 'gallery', wikidata: 'Q0' }),
  ] });
  assert.deepEqual([count, rejected], [2, []]);
});

test('a museum drawn twice is one, the one with hours', async () => {
  const { opportunities } = await read({ features: [
    object(1, { name: 'Invented Museum', website: 'https://invented.example', phone: '0' }),
    object(2, { name: 'The Invented Museum', opening_hours: '10:00-16:00' }, [176.101, -38.701]),
    object(3, { name: 'Invented Museum' }, [176.3, -38.7]),
  ] });
  assert.deepEqual(opportunities.map(({ id }) => id).toSorted(), ['osm-museums:way-2', 'osm-museums:way-3']);
});

test('an error or an empty answer is not an empty country', async () => {
  await assert.rejects(read({ error: 'timeout' }), /sans musées/);
  await assert.rejects(read({ features: [] }), /sans musées/);
});
