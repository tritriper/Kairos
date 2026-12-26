import assert from 'node:assert/strict';
import { afterEach, beforeEach, mock, test } from 'node:test';
import { PlaceFinder } from '../../server/place-finder.ts';
import { readSource } from '../../server/reader.ts';
import { noRedaction } from '../../server/vault.ts';
import source from './source.ts';

/** Saturday 4 May 2030 in New Zealand. */
const NOW = new Date('2030-05-03T20:00:00Z');

const date = (startDate: string, endDate = startDate, startTime: string | null = null, endTime: string | null = null) =>
  ({ startDate, endDate, startTime, endTime });

/** An invented event, in the format of the real answer. */
const event = (changes: Record<string, unknown> = {}) => ({
  id: '7',
  name: 'Invented Folk Night ',
  urlSlug: 'invented-folk-night',
  venue: 'Invented Hall',
  street: '1 Invented Street',
  cityName: 'Clyde',
  latitude: -45.19,
  longitude: 169.32,
  minPrice: 0,
  maxPrice: 0,
  priceInfo: 'Adults $20\nChildren $5',
  website: 'https://example.org/folk',
  bookingURL: 'https://example.com/tickets',
  summary: 'Songs &amp; stories.',
  description: '<p>Bring a <b>chair</b>.</p>',
  categories: [{ title: 'Music & Concerts' }, { title: 'Winter Events' }],
  occurrenceDates: [date('2030-06-01', '2030-06-01', '19:30:00', '22:00:00')],
  ...changes,
});

const places = {
  finder: async () =>
    new PlaceFinder([
      { name: 'Clyde', kind: 'Town', isFormer: false, districts: ['Central Otago District'], lat: -45.188, lon: 169.317 },
      { name: 'Cromwell', kind: 'Town', isFormer: false, districts: ['Central Otago District'], lat: -45.04, lon: 169.2 },
    ]),
};
const { signal } = new AbortController();
const read = (limit?: number) =>
  readSource({ ...source, pauseMs: 0 }, { secrets: {}, redact: noRedaction, places, signal, ...(limit && { limit }) });

/** Answers with one page of events after the other. */
function site(...pages: unknown[][]) {
  let page = 0;
  return mock.method(globalThis, 'fetch', async (_url: string | URL) => {
    const nodes = pages[page]!;
    page += 1;
    return Response.json({ data: { paginatedListings: { pageInfo: { hasNextPage: page < pages.length }, nodes } } });
  });
}

const queryOf = (call: { arguments: unknown[] }) => new URL(String(call.arguments[0])).searchParams.get('query') ?? '';

async function readOne(changes?: Record<string, unknown>) {
  site([event(changes)]);
  const { opportunities, rejected } = await read();
  mock.restoreAll();
  assert.deepEqual(rejected, []);
  assert.equal(opportunities.length, 1);
  return opportunities[0]!;
}

const slotsOf = async (...occurrenceDates: unknown[]) => {
  const { time } = await readOne({ occurrenceDates });
  assert.ok(time.kind === 'dated');
  return time.slots;
};

const priced = async (changes: Record<string, unknown>) => (await readOne(changes)).price;

const kindOf = async (name: string, category: string, description = '') => {
  const { type, tags } = await readOne({ name, description, summary: null, categories: [{ title: category }] });
  return [type, ...tags];
};

beforeEach(() => mock.timers.enable({ apis: ['Date'], now: NOW }));
afterEach(() => {
  mock.restoreAll();
  mock.timers.reset();
});

test('an event becomes an opportunity', async () => {
  const o = await readOne();
  assert.equal(o.id, 'central-otago:7');
  assert.equal(o.type, 'event');
  assert.equal(o.name, 'Invented Folk Night');
  assert.equal(o.summary, 'Songs & stories. Bring a chair .');
  assert.deepEqual(o.tags, ['concert']);
  assert.deepEqual(o.place, { name: 'Invented Hall, Clyde', lat: -45.19, lon: 169.32, exact: true, island: 'south' });
  assert.deepEqual(o.time, { kind: 'dated', slots: [{ start: '2030-06-01T19:30', end: '2030-06-01T22:00' }] });
  assert.equal(o.confirmed, true);
  assert.deepEqual(o.price, { kind: 'paid', min: 5, max: 20 });
  assert.deepEqual(o.details, { Tarif: 'Adults $20 Children $5', Adresse: '1 Invented Street' });
  assert.equal(o.source.url, 'https://www.centralotagonz.com/explore/listing/invented-folk-night/');
  assert.equal(o.officialUrl, 'https://example.org/folk');
  assert.equal((await readOne({ website: null })).officialUrl, 'https://example.com/tickets');
});

test('what the organiser leaves empty stays unknown', async () => {
  const o = await readOne({
    venue: null, street: null, latitude: null, longitude: null, priceInfo: null, website: null, summary: null,
    bookingURL: 'Ask at the hall', description: null, categories: [], occurrenceDates: [date('2030-06-01')],
  });
  assert.equal(o.summary, null);
  assert.equal(o.officialUrl, null);
  assert.deepEqual(o.tags, []);
  // The site writes 0 for an empty price: it does not mean free.
  assert.deepEqual(o.price, { kind: 'unknown' });
  assert.deepEqual([o.place.name, o.place.exact], ['Clyde', false]);
  assert.deepEqual(o.details, { Horaires: 'À vérifier : le site ne les donne pas' });
});

test('the price comes from the text, then from the amounts', async () => {
  assert.deepEqual(await priced({ priceInfo: 'Free entry' }), { kind: 'free' });
  assert.deepEqual(await priced({ priceInfo: 'Cash only', minPrice: 15, maxPrice: 15 }), { kind: 'paid', min: 15, max: 15 });
  assert.deepEqual(await priced({ priceInfo: null, maxPrice: 10 }), { kind: 'paid', min: null, max: 10 });
  assert.deepEqual(await priced({ priceInfo: null, minPrice: 20 }), { kind: 'paid', min: 20, max: null });
});

test('dates already past and dates entered twice are left out', async () => {
  const market = date('2030-05-05', '2030-05-05', '09:00:00', '13:00:00');
  assert.deepEqual(await slotsOf(date('2030-04-28'), market, market, date('2030-05-12', '2030-05-12', '09:00:00')), [
    { start: '2030-05-05T09:00', end: '2030-05-05T13:00' },
    { start: '2030-05-12T09:00', end: null },
  ]);
});

test('an event is kept until the end of its last day', async () => {
  const slots = await slotsOf(date('2030-05-04', '2030-05-04', '08:00:00', '09:00:00'));
  assert.deepEqual(slots, [{ start: '2030-05-04T08:00', end: '2030-05-04T09:00' }]);
});

test('an evening may end the next morning; an end before the start is unknown', async () => {
  assert.deepEqual(await slotsOf(date('2030-06-01', '2030-06-02', '20:00:00', '02:00:00')), [
    { start: '2030-06-01T20:00', end: '2030-06-02T02:00' },
  ]);
  assert.deepEqual(await slotsOf(date('2030-06-01', '2030-06-01', '20:00:00', '02:00:00')), [
    { start: '2030-06-01T20:00', end: null },
  ]);
});

test('over several days, the times are opening hours', async () => {
  const o = await readOne({
    summary: 'An exhibition of invented portraits.',
    occurrenceDates: [date('2030-05-01', '2030-06-30', '10:00:00', '17:00:00')],
  });
  assert.deepEqual(o.time, { kind: 'dated', slots: [{ start: '2030-05-01', end: '2030-06-30' }] });
  assert.equal(o.details.Horaires, '10:00 – 17:00');
  assert.equal(o.confirmed, true);
  assert.ok(o.tags.includes('exhibition'));
});

test('a long period that is no exhibition has to be confirmed', async () => {
  const week = await readOne({ occurrenceDates: [date('2030-06-01', '2030-06-07')] });
  assert.equal(week.confirmed, true);
  const longer = await readOne({ occurrenceDates: [date('2030-06-01', '2030-06-08')] });
  assert.equal(longer.confirmed, false);
  assert.match(String(longer.details.Date), /À vérifier/);
});

test('a position in another town gives way to the town, found at the end of the address when needed', async () => {
  const o = await readOne({ cityName: null, venue: null, street: '1 Invented Street, Cromwell ' });
  assert.deepEqual([o.place.name, o.place.lat, o.place.exact], ['1 Invented Street, Cromwell', -45.04, false]);
  const { place } = await readOne({ cityName: null, venue: 'Invented Hall', street: '1 A St, Cromwell, Otago 9310, New Zealand' });
  assert.deepEqual([place.name, place.lat], ['Invented Hall, Cromwell', -45.04]);
});

test('a place without a town keeps its position, and is refused without one', async () => {
  const park = { cityName: null, venue: 'Invented Park', street: 'Invented Park' };
  const o = await readOne(park);
  assert.deepEqual([o.place.name, o.place.lat, o.place.exact], ['Invented Park', -45.19, true]);
  site([event({ ...park, latitude: null, longitude: null })]);
  const { opportunities, rejected } = await read();
  assert.equal(opportunities.length, 0);
  assert.match(rejected[0]!.reason, /ni ville, ni position/);
});

test('a town given as the venue is only a town; the events centre is named after its category', async () => {
  for (const changes of [{ venue: 'Clyde', street: 'Clyde' }, { venue: null, street: 'In and Around' }]) {
    const { place } = await readOne(changes);
    assert.deepEqual([place.name, place.exact], ['Clyde', false]);
  }
  assert.equal((await readOne({ venue: 'Clyde', street: 'Invented Grounds' })).place.name, 'Invented Grounds, Clyde');
  const { place } = await readOne({ cityName: 'Cromwell ', venue: null, categories: [{ title: 'Te Puna Mahara' }] });
  assert.equal(place.name, 'Te Puna Mahara, Cromwell');
  const named = await readOne({ categories: [{ title: 'Te Puna Mahara' }] });
  assert.equal(named.place.name, 'Invented Hall, Clyde');
});

test('markets, races, sports to watch and films are told apart', async () => {
  assert.deepEqual(await kindOf('Invented Summer Markets', 'Food & Wine'), ['market', 'food-drink']);
  assert.deepEqual(await kindOf('Invented Market 2030', 'Summer Events'), ['market']);
  assert.deepEqual(await kindOf('Invented Festival', 'Arts & Culture', 'A comedy.'), ['event', 'theatre', 'festival']);
  const sports = 'Sports & Outdoor Events';
  assert.deepEqual(await kindOf('Invented 50', sports, 'A mountain ultra.'), ['race', 'official-race', 'trail']);
  assert.deepEqual(await kindOf('Invented Trots', sports), ['event', 'spectator-sport']);
  assert.deepEqual(await kindOf('Invented Film Night', sports, 'An ultra on screen.'), ['event', 'film']);
  assert.deepEqual(await kindOf('Invented Film Night', 'Music & Concerts'), ['event', 'film']);
});

test('cancelled events and business training are left out', async () => {
  site(['CANCELLED: Invented Night', 'Invented Night - Postponed', 'Invented Marketing Training', 'Invented Dog Training']
    .map((name, id) => event({ id: String(id), name })));
  const { read: count, opportunities, rejected } = await read();
  assert.deepEqual([count, opportunities.map((o) => o.name), rejected], [4, ['Invented Dog Training'], []]);
});

test('the list is read page after page, without the contacts of the organisers', async () => {
  const fetch = site([event()], [event({ id: '8' })]);
  const { opportunities } = await read();
  assert.deepEqual(opportunities.map((o) => o.id), ['central-otago:7', 'central-otago:8']);
  assert.deepEqual(fetch.mock.calls.map((call) => /offset: (\d+)/.exec(queryOf(call))?.[1]), ['0', '1']);
  assert.doesNotMatch(queryOf(fetch.mock.calls[0]!), /email|phone|contact|organiser/i);
});

test('a test asks for a few events only', async () => {
  const fetch = site([event()], []);
  await read(5);
  assert.equal(fetch.mock.callCount(), 1);
  assert.match(queryOf(fetch.mock.calls[0]!), /limit: 5,/);
});

test('an error, even with a part of the list, or an empty list keeps the previous data', async () => {
  const errors = [{ message: 'invented error' }];
  const list = { pageInfo: { hasNextPage: false }, nodes: [event()] };
  for (const data of [null, { paginatedListings: list }]) {
    mock.method(globalThis, 'fetch', async () => Response.json({ data, errors }));
    await assert.rejects(read(), /invented error/);
    mock.restoreAll();
  }
  site([]);
  await assert.rejects(read(), /vide/);
});
