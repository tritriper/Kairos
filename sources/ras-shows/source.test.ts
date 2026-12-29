import assert from 'node:assert/strict';
import { afterEach, mock, test } from 'node:test';
import { PlaceFinder } from '../../server/place-finder.ts';
import { readSource } from '../../server/reader.ts';
import { noRedaction } from '../../server/vault.ts';
import { toNzLocal } from '../../shared/nz-time.ts';
import source, { type SiteEvent } from './source.ts';

const day = (offset: number) => toNzLocal(Date.now() + offset * 86_400_000).slice(0, 10);
const NEXT_MONTH = day(30);

/** An invented show, in the format of the real answer. */
const show = (changes: Partial<SiteEvent> = {}) => ({
  id: 1,
  slug: 'invented-agricultural-pastoral-association',
  title: 'Invented Agricultural &#038; Pastoral Association 2020',
  description: '<p>NAIT National No: 000000</p>\n<h4>SHOW SCHEDULES</h4>\n<ul>\n<li>TBC</li>\n</ul>',
  url: 'https://example.org/event/invented/',
  website: '',
  timezone: 'UTC+12',
  start_date: `${NEXT_MONTH} 08:00:00`,
  end_date: `${NEXT_MONTH} 17:00:00`,
  venue: { venue: 'Invented Showgrounds', address: '1 Example Road', city: 'Taupō' },
  organizer: [{ organizer: 'Private Person', phone: '000 000 000', email: 'person@example.org' }],
  ...changes,
});
const page = (events: unknown[], total_pages = 1) => ({ events, total: events.length, total_pages });
const answer = (body: unknown) => mock.method(globalThis, 'fetch', async () => Response.json(body));

const { signal } = new AbortController();
const taupo = { name: 'Taupō', kind: 'Town', isFormer: false, districts: ['Taupo District'], lat: -38.69, lon: 176.07 };
const places = { finder: async () => new PlaceFinder([taupo]) };
const read = () => readSource({ ...source, pauseMs: 0 }, { secrets: {}, redact: noRedaction, places, signal });
const readOne = async (changes?: Partial<SiteEvent>) => {
  answer(page([show(changes)]));
  return (await read()).opportunities[0]!;
};

const on = (offset: number) => ({ start_date: `${day(offset)} 08:00:00`, end_date: `${day(offset)} 17:00:00` });

afterEach(() => mock.restoreAll());

test('a show becomes an opportunity, placed in its town', async () => {
  const o = await readOne();
  assert.equal(o.id, 'ras-shows:invented-agricultural-pastoral-association');
  assert.equal(o.name, 'Invented Agricultural & Pastoral Association');
  assert.deepEqual(o.tags, ['community', 'family']);
  assert.deepEqual(o.place, { name: 'Taupō', lat: -38.69, lon: 176.07, exact: false, island: 'north' });
  assert.equal(o.details['Adresse'], 'Invented Showgrounds, 1 Example Road');
  assert.equal(o.confirmed, true);
  assert.equal(o.summary, null);
  assert.equal(o.officialUrl, null);
});

test('the default hours of the site are not shown as opening hours', async () => {
  const usual = await readOne();
  assert.deepEqual(usual.time, { kind: 'dated', slots: [{ start: NEXT_MONTH, end: NEXT_MONTH }] });
  assert.ok('Horaires' in usual.details);

  const known = await readOne({ start_date: `${NEXT_MONTH} 09:00:00`, end_date: `${NEXT_MONTH} 15:30:00` });
  assert.deepEqual(known.time, {
    kind: 'dated',
    slots: [{ start: `${NEXT_MONTH}T09:00`, end: `${NEXT_MONTH}T15:30` }],
  });
  assert.ok(!('Horaires' in known.details));

  const overnight = await readOne({ start_date: `${NEXT_MONTH} 19:00:00`, end_date: `${day(31)} 04:00:00` });
  assert.deepEqual(overnight.time, { kind: 'dated', slots: [{ start: NEXT_MONTH, end: day(31) }] });
});

test('only the next edition is kept, whatever the page, with the same key every year', async () => {
  // The coming edition was edited by hand: it left its series, which keeps the old slug.
  const edited = show({ slug: 'fair-2020-2', ...on(0) });
  const series = show({ id: 10_000_001, slug: 'fair-2020', ...on(364) });
  const pages = [page([series, show({ slug: 'over', ...on(-2) })], 2), page([edited], 2)];
  const calls = mock.method(globalThis, 'fetch', async () => Response.json(pages.shift()));
  const { opportunities } = await read();
  assert.equal(calls.mock.callCount(), 2);
  const query = new URL(String(calls.mock.calls[1]?.arguments[0])).searchParams;
  assert.equal(query.get('page'), '2');
  assert.ok(query.get('start_date')! < day(0) && query.get('end_date')! > day(364));
  assert.deepEqual(opportunities.map((o) => o.id), ['ras-shows:fair']);
  assert.deepEqual(opportunities[0]!.time, { kind: 'dated', slots: [{ start: day(0), end: day(0) }] });

  assert.equal((await readOne({ id: 10_000_001, slug: 'fair-2020', ...on(364) })).id, 'ras-shows:fair');
});

test('a society can hold a fair and an equestrian show in the same year', async () => {
  const equestrian = { title: 'Invented Pastoral Association &#8211; EQUESTRIAN ONLY', slug: 'fair-2021', ...on(200) };
  answer(page([show({ slug: 'fair-2020' }), show(equestrian)]));
  const { opportunities } = await read();
  assert.deepEqual(opportunities.map((o) => o.id), ['ras-shows:fair', 'ras-shows:fair-equestrian']);
  assert.deepEqual(opportunities[1]!.tags, ['spectator-sport']);
});

test('a date the site worked out from an earlier year is to be confirmed', async () => {
  const year = NEXT_MONTH.slice(0, 4);
  const inSeries = 10_000_001;
  const repeated = await readOne({ id: inSeries, slug: 'fair-2020' });
  assert.equal(repeated.confirmed, false);
  assert.ok('Date' in repeated.details);
  assert.equal((await readOne({ id: inSeries, slug: 'fair' })).confirmed, false);
  assert.equal((await readOne({ id: inSeries, slug: `fair-${year}` })).confirmed, true);
  assert.equal((await readOne({ slug: 'fair-2020-2' })).confirmed, true);
});

test('a show called off in its title is left out', async () => {
  answer(page([show({ title: 'Invented Horse Show &#8211; NO SHOW IN 2030' }), show({ slug: 'other' })]));
  const { read: count, opportunities, rejected } = await read();
  assert.deepEqual([count, opportunities.length, rejected.length], [2, 1, 0]);
});

test('a show moved within its season is given at its new date, not one called off for the year', async () => {
  const calledOff = show({ slug: 'fair-2021', title: 'Invented Pastoral Fair - POSTPONED', ...on(30) });
  const byRule = show({ id: 10_000_001, slug: 'fair-2020', ...on(30) });
  const moved = show({ slug: 'fair-2021-2', ...on(44) });
  for (const first of [calledOff, byRule]) {
    answer(page([first, moved]));
    const { opportunities } = await read();
    assert.deepEqual(opportunities.map((o) => o.time), [{ kind: 'dated', slots: [{ start: day(44), end: day(44) }] }]);
  }
  answer(page([calledOff, show({ id: 10_000_001, slug: 'fair-2020', ...on(364) })]));
  assert.equal((await read()).opportunities.length, 0);
});

test('a horse show is a sport to watch, and real sentences make the summary', async () => {
  const o = await readOne({
    title: 'Invented Horse Show',
    description: '<p>A day of invented jumping.</p><p>Show Results</p>',
    website: 'www.example.org',
  });
  assert.deepEqual(o.tags, ['spectator-sport']);
  assert.equal(o.summary, 'A day of invented jumping.');
  assert.equal(o.officialUrl, 'https://www.example.org');
});

test('a town with namesakes is looked for in its region', async () => {
  const richmond = { ...taupo, name: 'Richmond', lat: -41.34, lon: 173.18, districts: ['Tasman District'] };
  const namesake = { ...richmond, lat: -43.52, lon: 172.65, districts: ['Christchurch City'] };
  const finder = async () => new PlaceFinder([richmond, namesake]);
  answer(page([show({ venue: { city: 'Richmond' } })]));
  const options = { secrets: {}, redact: noRedaction, places: { finder }, signal };
  const { opportunities } = await readSource({ ...source, pauseMs: 0 }, options);
  assert.equal(opportunities[0]!.place.lat, -41.34);
});

test('a show without a place is refused', async () => {
  answer(page([show({ venue: [] })]));
  const { opportunities, rejected } = await read();
  assert.equal(opportunities.length, 0);
  assert.match(rejected[0]!.reason, /^place/);
});

test('the people the site names never leave the read', async () => {
  answer(page([show()]));
  const items = [];
  const context = { fetch: globalThis.fetch, secrets: {}, file: '', limit: null, signal };
  for await (const item of source.read(context)) items.push(item);
  assert.equal(items.length, 1);
  assert.doesNotMatch(JSON.stringify(items), /organizer|Private Person|person@|000 000 000/);
});

test('an empty calendar gives nothing; an unknown answer or an error stops the read', async () => {
  answer(page([], 0));
  assert.equal((await read()).read, 0);
  answer({ code: 'rest_no_route', message: 'No route' });
  await assert.rejects(read(), /sans événements/);
  mock.method(globalThis, 'fetch', async () => new Response('Forbidden', { status: 403 }));
  await assert.rejects(read(), /HTTP 403/);
});
