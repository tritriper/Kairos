import assert from 'node:assert/strict';
import { afterEach, beforeEach, mock, test } from 'node:test';
import { readSource } from '../../server/reader.ts';
import { noRedaction } from '../../server/vault.ts';
import source from './source.ts';

/** Saturday 9 January 2027 in New Zealand. */
const NOW = new Date('2027-01-08T20:00:00Z');

/** An invented event, in the format of the real list. */
const listed = (changes: Record<string, unknown> = {}) => ({
  URL: '/events/all-events/invented-night',
  NodeGUID: '00000000-0000-4000-8000-000000000001',
  ClassName: 'TAU.Event',
  Title: 'Invented Night ',
  Description: 'An evening of invented songs &amp; stories.',
  Category: { NodeAlias: 'Music', CategoryName: 'Music' },
  SubCategories: [{ NodeAlias: 'Live-concert', SubCategoryName: 'Live concert' }],
  Latitude: null,
  Longitude: null,
  Date: { Type: 'date-range', Value: ['12/03/2027', '13/03/2027'], StartDate: null, EndDate: null },
  StickerText: '',
  TotalCount: 1,
  Price: '$39.90 - $1,089.00',
  ...changes,
});

const GMAP = '<div class="gmap" data-latitude="-36.80" data-longitude="174.75" data-zoom-level="16"></div>';
const LINK = '<a href="https://example.org/night?a=1&amp;b=2" class="x" target="_blank">\n Visit website\n</a>';

const html = ({ sessions = [] as string[], venue = '<span class="event-details__text event-details__location">Invented Hall</span>', map = GMAP, link = LINK } = {}) => `
<main data-class-name="TAU.Event">${venue}${map}${link}
<ul class="event-date-time__list">${sessions
    .map((s) => `<li class="event-date-time__item"><span>${s.slice(0, 10)}</span>\n ${s.slice(10)} </li>`)
    .join('\n')}</ul></main>`;

/** Answers the list, then the page of each event. */
const site = (events: unknown[], page = html()) =>
  mock.method(globalThis, 'fetch', async (url: string | URL) =>
    String(url).includes('/api/events/get') ? Response.json(events) : new Response(page));

const { signal } = new AbortController();
const read = (limit?: number) =>
  readSource({ ...source, pauseMs: 0 }, { secrets: {}, redact: noRedaction, signal, ...(limit && { limit }) });
const readOne = async (changes?: Record<string, unknown>, page?: string) => {
  site([listed(changes)], page);
  const { opportunities, rejected } = await read();
  assert.deepEqual(rejected, []);
  return opportunities[0]!;
};
const slotsOf = async (...sessions: string[]) => {
  const { time } = await readOne({}, html({ sessions }));
  return time.kind === 'dated' ? time.slots.map((s) => [s.start, s.end]) : [];
};

beforeEach(() => mock.timers.enable({ apis: ['Date'], now: NOW }));
afterEach(() => {
  mock.timers.reset();
  mock.restoreAll();
});

test('an event becomes an opportunity, with the hours and the position of its page', async () => {
  const o = await readOne({}, html({ sessions: ['Fri 12 Mar 7:30pm - 9pm', 'Sat 13 Mar 2pm'] }));
  assert.equal(o.id, 'auckland-events:00000000-0000-4000-8000-000000000001');
  assert.equal(o.type, 'event');
  assert.equal(o.name, 'Invented Night');
  assert.equal(o.summary, 'An evening of invented songs & stories.');
  assert.deepEqual(o.tags, ['concert']);
  assert.deepEqual(o.place, { name: 'Invented Hall, Auckland', lat: -36.8, lon: 174.75, exact: true, island: 'north' });
  assert.deepEqual(o.time, {
    kind: 'dated',
    slots: [
      { start: '2027-03-12T19:30', end: '2027-03-12T21:00' },
      { start: '2027-03-13T14:00', end: null },
    ],
  });
  assert.deepEqual(o.price, { kind: 'paid', min: 39.9, max: 1089 });
  assert.deepEqual(o.details, { Genre: 'Live concert' });
  assert.equal(o.source.url, 'https://www.aucklandnz.com/events/all-events/invented-night');
  assert.equal(o.officialUrl, 'https://example.org/night?a=1&b=2');
});

const box = (value: string) => `<li><p class="item__label"><span class="label__english">Location</span>
  <span class="label__tereo">Te wāhi</span></p> ${value}</li>`;
const nameOf = async (venue: string) => (await readOne({}, html({ venue }))).place.name;

test('the layout of the major festivals gives the venue too', async () => {
  const linked = '<a href="/explore/hall" class="generic-info__item__value icon-left"> Invented Hall | H&#x14D;ro </a>';
  assert.equal(await nameOf(box(linked)), 'Invented Hall | Hōro, Auckland');
  assert.equal(await nameOf(box('<h6 class="generic-info__item__value">Invented Tent</h6>')), 'Invented Tent, Auckland');
  // The next box is not the venue.
  assert.equal(await nameOf(`${box('')}<li><a class="generic-info__item__value">Visit website</a></li>`), 'Auckland');
  assert.equal(await nameOf(''), 'Auckland');
});

test('several venues have only one position, which is not exact', async () => {
  const venue = '<span class="event-details__location">Invented Theatre &amp; Other Centre</span>';
  assert.equal((await readOne({}, html({ venue }))).place.exact, false);
});

test('sessions past midnight, all day, or entered twice', async () => {
  assert.deepEqual(await slotsOf('Thu 31 Dec 11:45pm - Fri 01 Jan 12:15am'), [['2026-12-31T23:45', '2027-01-01T00:15']]);
  assert.deepEqual(await slotsOf('Fri 12 Mar 9pm - 2am'), [['2027-03-12T21:00', '2027-03-13T02:00']]);
  assert.deepEqual(await slotsOf('Fri 12 Mar 7pm - 12am'), [['2027-03-12T19:00', '2027-03-13T00:00']]);
  assert.deepEqual(await slotsOf('Fri 12 Mar 12pm - 12:30pm'), [['2027-03-12T12:00', '2027-03-12T12:30']]);
  assert.deepEqual(await slotsOf('Mon 08 Mar 12am - Fri 12 Mar 12am'), [['2027-03-08', '2027-03-12']]);
  assert.deepEqual(await slotsOf('Tue 03 Nov 8am - Sat 05 Feb 6pm'), [['2026-11-03', '2028-02-05']]);
  assert.deepEqual(await slotsOf('Fri 12 Mar 12am - 11:59pm', 'Sat 13 Mar'), [
    ['2027-03-12', '2027-03-12'],
    ['2027-03-13', '2027-03-13'],
  ]);
  assert.deepEqual(await slotsOf('Fri 12 Mar 12am - 11am'), [['2027-03-12', '2027-03-12T11:00']]);
  assert.deepEqual(await slotsOf('Fri 12 Mar 7pm', 'Fri 12 Mar 7pm - 7pm'), [['2027-03-12T19:00', null]]);
});

test('the weekday gives the year of a session', async () => {
  assert.deepEqual(await slotsOf('Mon 15 May 10am'), [['2028-05-15T10:00', null]]);
  assert.deepEqual(await slotsOf('Tue 29 Feb 9am'), [['2028-02-29T09:00', null]]);
});

test('a session that cannot be read refuses the event rather than dropping it', async () => {
  for (const [session, reason] of [['Fri 12 Mar from 7', /séance illisible/], ['Mon 30 Feb 7pm', /jour impossible/]] as const) {
    site([listed()], html({ sessions: [session] }));
    const { opportunities, rejected } = await read();
    assert.equal(opportunities.length, 0);
    assert.match(rejected[0]!.reason, reason);
  }
});

test('without sessions, the days of the list are kept and the hours are to be checked', async () => {
  const range = await readOne();
  assert.deepEqual(range.time, { kind: 'dated', slots: [{ start: '2027-03-12', end: '2027-03-13' }] });
  assert.ok('Horaires' in range.details);

  const days = await readOne({ Date: { Type: 'dates', Value: ['12/03/2027', '16/03/2027'], EndDate: null } });
  assert.deepEqual(days.time, {
    kind: 'dated',
    slots: [{ start: '2027-03-12', end: '2027-03-12' }, { start: '2027-03-16', end: '2027-03-16' }],
  });
});

const weekly = (Value: string[], EndDate: string) => readOne({ Date: { Type: 'schedule', Value, EndDate } });

test('a weekly event becomes its next days, one year ahead at most unless it is every day', async () => {
  assert.deepEqual((await weekly(['Saturday', 'Sunday'], '16/01/2027')).time, {
    kind: 'dated',
    slots: ['2027-01-09', '2027-01-10', '2027-01-16'].map((day) => ({ start: day, end: day })),
  });
  const everyDay = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  assert.deepEqual((await weekly(everyDay, '17/05/2030')).time, {
    kind: 'dated',
    slots: [{ start: '2027-01-09', end: '2030-05-17' }],
  });
  site([listed({ Date: { Type: 'schedule', Value: ['Monday'], EndDate: '10/01/2027' } })]);
  assert.deepEqual([(await read()).opportunities, (await read()).rejected], [[], []]);

  const saturdays = (await weekly(['Saturday'], '18/05/2030')).time;
  assert.equal(saturdays.kind === 'dated' && saturdays.slots.at(-1)?.start, '2028-01-22');
});

const priceOf = async (Price: string) => {
  const { price, details } = await readOne({ Price });
  return [price, details['Prix annoncé']];
};

test('prices: free, from, unknown, and the words that say more', async () => {
  assert.deepEqual(await priceOf('Free Admission'), [{ kind: 'free' }, undefined]);
  assert.deepEqual(await priceOf('$25 '), [{ kind: 'paid', min: 25, max: 25 }, undefined]);
  assert.deepEqual(await priceOf('Tickets from $25'), [{ kind: 'paid', min: 25, max: null }, undefined]);
  assert.deepEqual(await priceOf('From 25'), [{ kind: 'paid', min: 25, max: null }, undefined]);
  assert.deepEqual(await priceOf('$25 - NZ$30 + BF'), [{ kind: 'paid', min: 25, max: 30 }, '$25 - NZ$30 + frais de réservation']);
  assert.deepEqual(await priceOf('$11 pp'), [{ kind: 'paid', min: 11, max: 11 }, '$11 par personne']);
  assert.deepEqual(await priceOf(''), [{ kind: 'unknown' }, undefined]);
  assert.deepEqual(await priceOf('TBC'), [{ kind: 'unknown' }, undefined]);
  assert.deepEqual(await priceOf('FREE with invented entry'), [{ kind: 'unknown' }, 'FREE with invented entry']);
  assert.deepEqual(await priceOf('On sale, 9 Dec 10am'), [{ kind: 'unknown' }, 'On sale, 9 Dec 10am']);
});

test('markets, festivals, sold out and called off events', async () => {
  assert.equal((await readOne({ Title: 'Invented Market ' })).type, 'market');
  const festival = await readOne({ Title: 'Invented Fest 2027', Category: { CategoryName: 'Sports' }, SubCategories: [] });
  assert.deepEqual(festival.tags, ['spectator-sport', 'festival']);
  assert.equal(festival.details['Genre'], 'Sports');
  assert.equal((await readOne({ StickerText: 'Sold Out' })).details['Billets'], 'Complet');

  site([listed({ StickerText: 'Cancelled' }), listed({ Title: 'POSTPONED: Invented Night' })]);
  const { read: count, opportunities, rejected } = await read();
  assert.deepEqual([count, opportunities.length, rejected.length], [2, 0, 0]);
});

test('an event without a position is refused; one without a website is kept', async () => {
  assert.equal((await readOne({}, html({ link: '' }))).officialUrl, null);
  assert.equal((await readOne({}, html({ link: LINK.replace('https://example.org', '/local') }))).officialUrl, null);
  const bare = await readOne({}, html({ link: LINK.replace('https://example.org', 'www.example.org') }));
  assert.equal(bare.officialUrl, 'https://www.example.org/night?a=1&b=2');
  site([listed()], html({ map: '' }));
  const { opportunities, rejected } = await read();
  assert.equal(opportunities.length, 0);
  assert.match(rejected[0]!.reason, /ne donne pas sa position/);
});

const countItems = async (limit: number | null) => {
  let items = 0;
  const context = { fetch: globalThis.fetch, secrets: {}, file: '', limit, signal };
  for await (const _ of source.read(context)) items += 1;
  return items;
};

test('every batch is read, and « Tester » asks only for what it needs', async () => {
  const events = Array.from({ length: 501 }, (_, n) => listed({ NodeGUID: `${n}`, TotalCount: 501 }));
  const asked: string[] = [];
  mock.method(globalThis, 'fetch', async (url: string | URL) => {
    const { pathname, searchParams } = new URL(url);
    if (!pathname.startsWith('/api/')) return new Response(html());
    const size = Number(searchParams.get('batchSize'));
    const batch = Number(searchParams.get('batchNumber'));
    asked.push(`${batch} × ${size}`);
    return Response.json(events.slice((batch - 1) * size, batch * size));
  });
  assert.equal(await countItems(null), 501);
  assert.equal(await countItems(2), 2);
  assert.deepEqual(asked, ['1 × 500', '2 × 500', '1 × 2']);
});

const siteWithBroken = (broken: number) => {
  const events = Array.from({ length: 10 }, (_, n) => listed({ NodeGUID: `${n}`, URL: `/event/${n}`, TotalCount: 10 }));
  mock.method(globalThis, 'fetch', async (url: string | URL) => {
    if (String(url).includes('/api/')) return Response.json(events);
    return Number(String(url).split('/').at(-1)) < broken ? new Response('Error', { status: 500 }) : new Response(html());
  });
};

test('a few pages in error do not hold back the others; more stop the read', async () => {
  siteWithBroken(5);
  const { opportunities, rejected } = await read();
  assert.equal(opportunities.length, 5);
  assert.deepEqual(rejected.map((r) => r.count), [5]);
  assert.match(rejected[0]!.reason, /page de l’événement est en erreur/);
  siteWithBroken(6);
  await assert.rejects(read(), /HTTP 500/);
});

test('an empty list gives nothing; anything unexpected stops the read', async () => {
  site([]);
  assert.equal((await read()).read, 0);
  site([listed({ TotalCount: 2 })]);
  await assert.rejects(read(), /Liste incomplète : 1 événements sur 2/);
  mock.method(globalThis, 'fetch', async () => Response.json({ Message: 'error' }));
  await assert.rejects(read(), /sans événements/);
  site([listed()], '<title>Just a moment...</title>');
  await assert.rejects(read(), /Page sans événement/);
  mock.method(globalThis, 'fetch', async () => new Response('Forbidden', { status: 403 }));
  await assert.rejects(read(), /HTTP 403/);
});
