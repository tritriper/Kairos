import assert from 'node:assert/strict';
import { afterEach, beforeEach, mock, test } from 'node:test';
import { PlaceFinder } from '../../server/place-finder.ts';
import { readSource } from '../../server/reader.ts';
import { noRedaction } from '../../server/vault.ts';
import source from './source.ts';

/** Saturday 4 May 2030 in New Zealand. */
const NOW = new Date('2030-05-03T20:00:00Z');

/** Writes a value as the site does: one flat array, where objects and arrays hold indexes. */
function flatten(root: unknown): unknown[] {
  const table: unknown[] = [];
  const add = (value: unknown): number => {
    if (value === null) return -5;
    if (value === undefined) return -7;
    const index = table.push(value) - 1;
    if (Array.isArray(value)) table[index] = value.map(add);
    else if (typeof value === 'object') {
      table[index] = Object.fromEntries(Object.entries(value).map(([key, inside]) => [`_${add(key)}`, add(inside)]));
    }
    return index;
  };
  add(root);
  return table;
}

/** Last second of each day, New Zealand winter time. */
const lastSecondOf = (...days: string[]) => days.map((day) => ({ eventDate: `${day}T11:59:59.000Z` }));

/** An invented event, in the format of the real page. */
function page(changes: Record<string, unknown> = {}): string {
  const event = {
    recId: '1',
    title: 'Invented Folk &#8211; Night',
    description: '<p>Songs &amp; stories.</p>',
    categories: [{ catName: 'All Events' }, { catName: 'Music' }],
    dates: lastSecondOf('2030-06-08'),
    times: '6:00pm - 9:30pm',
    admission: 'Adults $20, children free',
    location: 'Invented Hall',
    city: 'Wanaka',
    latitude: -44.7,
    longitude: 169.14,
    linkUrl: 'https://example.org/folk',
    email: 'someone@example.org',
    phone: '000 someone',
    udfs: [{ name: 'Group Reservation Email', value_string: 'someone@example.org' }],
    ...changes,
  };
  const other = { recId: '99', title: 'Another event, in the menu' };
  const data = { loaderData: { root: { menu: [other], pageContent: { templateData: event }, readAt: null } } };
  const stream = `${JSON.stringify(flatten(data))}\n`;
  const half = Math.floor(stream.length / 2);
  return [stream.slice(0, half), stream.slice(half), 'P1:[]\n']
    .map((chunk) => `<script>window.__reactRouterContext.streamController.enqueue(${JSON.stringify(chunk)});</script>`)
    .join('');
}

const lakes = { isFormer: false, districts: ['Queenstown-Lakes District'] };
const places = {
  finder: async () =>
    new PlaceFinder([
      { name: 'Wānaka', kind: 'Town', ...lakes, lat: -44.701, lon: 169.13 },
      { name: 'Cardrona', kind: 'Locality', ...lakes, lat: -44.88, lon: 169 },
      { name: 'Lake Hāwea', kind: 'Town', ...lakes, lat: -44.61, lon: 169.26 },
    ]),
};
const { signal } = new AbortController();
const read = (limit?: number) =>
  readSource({ ...source, pauseMs: 0 }, { secrets: {}, redact: noRedaction, places, signal, ...(limit && { limit }) });

/** Answers with the site map, then with one page after the other. */
function site(...pages: (string | Response)[]) {
  const paths = ['events/', ...pages.map((_, i) => `event/invented/${i + 1}/`)];
  const siteMap = paths.map((path) => `<loc>https://wanaka.co.nz/${path}</loc>`).join('');
  return mock.method(globalThis, 'fetch', async (url: string | URL) => {
    if (String(url).endsWith('/sitemap.xml')) return new Response(siteMap);
    const answer = pages[Number(/(\d+)\/$/.exec(String(url))![1]) - 1]!;
    return typeof answer === 'string' ? new Response(answer) : answer;
  });
}

async function readOne(changes?: Record<string, unknown>) {
  site(page(changes));
  const { opportunities, rejected } = await read();
  mock.restoreAll();
  assert.deepEqual(rejected, []);
  return opportunities[0]!;
}

const broken = () => new Response('broken', { status: 500 });

async function placeOf(location: string) {
  const { place } = await readOne({ location, city: undefined, latitude: undefined, longitude: undefined });
  return [place.name, place.lat];
}

beforeEach(() => mock.timers.enable({ apis: ['Date'], now: NOW }));
afterEach(() => {
  mock.restoreAll();
  mock.timers.reset();
});

test('an event becomes an opportunity, without the contacts of the organiser', async () => {
  const o = await readOne();
  assert.equal(o.id, 'wanaka:1');
  assert.equal(o.type, 'event');
  assert.equal(o.name, 'Invented Folk – Night');
  assert.equal(o.summary, 'Songs & stories.');
  assert.deepEqual(o.tags, ['concert']);
  assert.deepEqual(o.place, { name: 'Invented Hall, Wānaka', lat: -44.7, lon: 169.14, exact: true, island: 'south' });
  assert.deepEqual(o.time, { kind: 'dated', slots: [{ start: '2030-06-08T18:00', end: '2030-06-08T21:30' }] });
  assert.deepEqual(o.price, { kind: 'paid', min: 20, max: 20 });
  assert.deepEqual(o.details, { Horaires: '6:00pm - 9:30pm', Tarif: 'Adults $20, children free' });
  assert.equal(o.source.url, 'https://wanaka.co.nz/event/invented/1/');
  assert.equal(o.officialUrl, 'https://example.org/folk');
  assert.doesNotMatch(JSON.stringify(o), /someone/i);
});

test('what the organiser leaves empty stays unknown', async () => {
  const o = await readOne({
    description: null, times: undefined, admission: undefined, location: undefined, city: undefined,
    latitude: undefined, longitude: undefined, linkUrl: 'not a link', udfs: undefined, categories: undefined,
  });
  assert.equal(o.summary, null);
  assert.deepEqual(o.tags, []);
  assert.deepEqual(o.time, { kind: 'dated', slots: [{ start: '2030-06-08', end: '2030-06-08' }] });
  assert.deepEqual(o.price, { kind: 'unknown' });
  assert.deepEqual(o.details, { Horaires: 'À vérifier : le site ne les donne pas' });
  assert.equal(o.officialUrl, null);
  assert.deepEqual([o.place.name, o.place.lat, o.place.exact], ['Wānaka', -44.701, false]);
});

test('every coming day of a series is kept, and past ones are left out', async () => {
  const dates = lastSecondOf('2030-05-02', '2030-05-04', '2030-05-11');
  const { time } = await readOne({ dates, times: '10pm - 1am' });
  assert.deepEqual(time, {
    kind: 'dated',
    slots: [
      { start: '2030-05-04T22:00', end: '2030-05-05T01:00' },
      { start: '2030-05-11T22:00', end: '2030-05-12T01:00' },
    ],
  });
  const endless = Array.from({ length: 200 }, (_, i) => new Date(NOW.getTime() + i * 86_400_000).toISOString());
  const long = await readOne({ dates: endless.map((eventDate) => ({ eventDate })) });
  assert.equal(long.time.kind === 'dated' && long.time.slots.length, 100);
});

test('hours that say nothing are not shown as hours', async () => {
  const blank = await readOne({ times: '12:00pm - 12:00pm' });
  assert.deepEqual(blank.time, { kind: 'dated', slots: [{ start: '2030-06-08', end: '2030-06-08' }] });
  assert.equal(blank.details.Horaires, 'À vérifier : le site ne les donne pas');
  assert.equal((await readOne({ times: 'Tuesday & Wednesday' })).details.Horaires, 'Tuesday & Wednesday');
});

test('the price and the age come from the fields of the organiser when there is no admission', async () => {
  const priced = (...udfs: string[][]) =>
    readOne({ admission: undefined, udfs: udfs.map(([name, value_string]) => ({ name, value_string })) });
  const range = await priced(['Min Price', '$15'], ['Max Price', '$40']);
  assert.deepEqual(range.price, { kind: 'paid', min: 15, max: 40 });
  const explained = await priced(['Price Info', 'Includes an invented lunch.'], ['Min Price', '$70']);
  assert.deepEqual(explained.price, { kind: 'paid', min: 70, max: 70 });
  assert.deepEqual((await priced(['Price Info', 'Free'])).price, { kind: 'free' });
  assert.equal((await priced(['Min Age', '18'])).details['Âge minimum'], '18 ans');
  assert.equal((await priced(['Min Age', '0'])).details['Âge minimum'], undefined);
  assert.deepEqual((await readOne({ admission: '$200+' })).price, { kind: 'paid', min: 200, max: null });
  assert.deepEqual((await readOne({ admission: '$30+bf' })).price, { kind: 'paid', min: 30, max: 30 });
});

test('a village named by the venue is the town, a road that bears its name is not', async () => {
  assert.deepEqual(await placeOf('Snow Hut Cardrona Valley'), ['Snow Hut Cardrona Valley', -44.88]);
  assert.deepEqual(await placeOf('1 Cardrona Valley Road'), ['1 Cardrona Valley Road, Wānaka', -44.701]);
  assert.deepEqual(await placeOf('Hawea Hall'), ['Hawea Hall, Lake Hāwea', -44.61]);
  assert.deepEqual(await placeOf('Lake Front, Wanaka 9382'), ['Lake Front, Wanaka 9382', -44.701]);
});

test('races, markets and volunteering are told apart', async () => {
  const race = await readOne({ title: 'The Invented', description: 'An invented 12km trail marathon.', categories: [] });
  assert.deepEqual([race.type, race.tags], ['race', ['official-race', 'trail']]);
  const triathlon = await readOne({ title: 'Invented Triathlon', categories: [{ catName: 'Sporting' }] });
  assert.equal(triathlon.type, 'race');
  assert.equal((await readOne({ title: 'Invented movie marathon' })).type, 'event');
  assert.equal((await readOne({ title: 'Invented Artisan Market' })).type, 'market');
  const help = await readOne({ title: 'Volunteer: marshal the marathon', categories: [{ catName: 'All Events' }] });
  assert.deepEqual([help.type, help.tags], ['event', ['community']]);
  const festival = await readOne({ description: 'Our biggest music festival.', categories: [] });
  assert.deepEqual(festival.tags, ['festival', 'concert']);
});

test('an event entered twice is kept once, as last entered', async () => {
  site(page({ times: undefined }), page({ recId: '2' }), page({ recId: '3', dates: lastSecondOf('2030-06-09') }));
  const { opportunities } = await read();
  assert.deepEqual(opportunities.map((o) => o.id), ['wanaka:2', 'wanaka:3']);
});

test('cancelled and past events are left out', async () => {
  site(
    page({ udfs: [{ name: 'Event Status', value_string: 'Cancelled' }] }),
    page({ recId: '2', title: 'POSTPONED: Invented Night' }),
    page({ recId: '3', dates: lastSecondOf('2030-05-01') }),
  );
  const { read: count, opportunities, rejected } = await read();
  assert.deepEqual([count, opportunities.length, rejected.length], [3, 0, 0]);
});

test('an unreadable page is refused, a removed one is skipped, the others are kept', async () => {
  const cutShort = '<script>window.__reactRouterContext.streamController.enqueue("[{");</script>';
  site('<html></html>', cutShort, page({ recId: '3' }), new Response('gone', { status: 404 }));
  const { read: count, opportunities, rejected } = await read();
  assert.equal(count, 3);
  assert.deepEqual(rejected.map(({ reason, count: times }) => [reason, times]), [
    ['lecture impossible : page sans événement', 2],
  ]);
  assert.deepEqual(opportunities.map((o) => o.id), ['wanaka:3']);
});

test('a few pages in error do not hold back the others; more, or a refusal, stop the read', async () => {
  site(broken(), broken(), broken(), page({ recId: '4' }));
  const { opportunities, rejected } = await read();
  assert.deepEqual([opportunities.length, rejected[0]!.count], [1, 3]);
  mock.restoreAll();
  site(broken(), broken(), broken(), broken(), page({ recId: '5' }));
  await assert.rejects(read(), /HTTP 500/);
  mock.restoreAll();
  site(page(), new Response('refused', { status: 403 }));
  await assert.rejects(read(), /HTTP 403/);
});

test('a site map without events stops the read; a test reads only a few pages', async () => {
  site();
  await assert.rejects(read(), /Plan du site sans événements/);
  mock.restoreAll();
  const calls = site(...Array.from({ length: 9 }, (_, i) => page({ recId: String(i + 1), title: `Night ${i}` })));
  assert.equal((await read(20)).read, 3);
  assert.equal(calls.mock.callCount(), 4);
});
