import assert from 'node:assert/strict';
import { afterEach, beforeEach, mock, test } from 'node:test';
import { PlaceFinder } from '../../server/place-finder.ts';
import { readSource } from '../../server/reader.ts';
import { noRedaction } from '../../server/vault.ts';
import source from './source.ts';

/** Saturday 9 January 2027 in New Zealand. */
const NOW = new Date('2027-01-08T20:00:00Z');
const SITE = 'https://www.wellingtonnz.com';

interface PageOptions {
  event?: Record<string, unknown>;
  address?: Record<string, string> | null;
  /** Label → value, as shown under the title. */
  facts?: Record<string, string>;
  categories?: string[];
  website?: string | null;
  badge?: string;
  /** Name, day and venue of each date listed under the text. */
  sessions?: string[][];
}

const link = (href: string, name: string) => `<a href="${href}" rel="noopener" class="button-text ${name}" outlined>`;

/** An invented event, in the format of the real page. */
function page({
  event = {},
  address = { streetAddress: '1 Invented Street', addressLocality: 'Wellington', postalCode: '6011' },
  facts = { Date: '12 March 2027', Venue: 'Invented Hall &amp; Theatre' },
  categories = ['Music', 'Kids event'],
  website = 'https://example.org/night?a=1&amp;b=2',
  badge,
  sessions = [],
}: PageOptions = {}): string {
  const data = {
    '@type': 'MusicEvent',
    name: 'Invented Night',
    description: 'An evening of invented songs &amp; stories.',
    startDate: '2027-03-12',
    endDate: '2027-03-12',
    location: { '@type': 'Place', address: { addressRegion: 'Wellington', ...address } },
    ...event,
  };
  return [
    `<script nonce="x" type="application/ld+json" data-hid="1">${JSON.stringify({ '@graph': [{ '@type': 'Organization' }, data] })}</script>`,
    badge && `<div class="events-badge events-badge--large image-header__badge" data-v-1><p class="copy">${badge}</p></div>`,
    '<li class="detail"><div class="detail__title" data-v-1>Website</div>',
    website && `${link(website, 'detail__content detail__content--link')}Invented</a></li>`,
    `${link('https://example.com/tickets', 'image-header__cta')}Book now</a>`,
    ...Object.entries(facts).map(([label, value]) =>
      `<li><div class="detail__title" data-v-1>${label}</div><p class="detail__content" data-v-1>${value} </p></li>`),
    ...sessions.map(([name, ...infos]) =>
      `<article class="entry" data-v-1><header class="entry__header"><h3 class="entry__title" data-v-1>${name}</h3>` +
      `<div class="entry__infos" data-v-1><!--[-->${infos.map((info) => `<span data-v-1>${info}</span>`).join('')}<!--]--></div>` +
      '<a href="https://example.com/seat" class="button-text entry__link">Book now</a></header></article>'),
    ...categories.map((name) => `<a href="/visit/events" class="category-tags__tag" rel="nofollow">${name}</a>`),
  ].join('');
}

const places = {
  finder: async () =>
    new PlaceFinder([
      { name: 'Wellington', kind: 'City', isFormer: false, districts: ['Wellington City'], lat: -41.29, lon: 174.78 },
      { name: 'Newtown', kind: 'Suburb', isFormer: false, districts: ['Wellington City'], lat: -41.31, lon: 174.78 },
      { name: 'Porirua', kind: 'City', isFormer: false, districts: ['Porirua City'], lat: -41.13, lon: 174.84 },
      { name: 'Upper Hutt', kind: 'City', isFormer: false, districts: ['Upper Hutt City'], lat: -41.12, lon: 175.07 },
    ]),
};
const { signal } = new AbortController();
const read = (limit?: number) =>
  readSource({ ...source, pauseMs: 0 }, { secrets: {}, redact: noRedaction, places, signal, ...(limit && { limit }) });

const siteMap = (...urls: string[]) => new Response(urls.map((url) => `<url><loc>${url}</loc></url>`).join('\n'));

/** Answers with the two levels of the site map, then with one page after the other: its HTML, or a status in error. */
function site(...pages: (string | number)[]) {
  return mock.method(globalThis, 'fetch', async (input: string | URL) => {
    const url = String(input);
    if (url.endsWith('/sitemap.xml')) return siteMap(`${url}/sitemap/Pages/1`, `${url}/sitemap/Pages/2`);
    if (url.endsWith('/Pages/1')) return siteMap(`${SITE}/visit/events`, `${SITE}/visit/events/night-0/an-article`);
    if (url.endsWith('/Pages/2')) return siteMap(...pages.map((_, i) => `${SITE}/visit/events/night-${i}`));
    const answer = pages[Number(url.split('-').at(-1))];
    return typeof answer === 'string' ? new Response(answer) : new Response('Error', { status: answer ?? 404 });
  });
}

async function readOne(options?: PageOptions) {
  site(page(options));
  const { opportunities, rejected } = await read();
  mock.restoreAll();
  assert.deepEqual(rejected, []);
  return opportunities[0]!;
}

async function reasonFor(html: string) {
  site(html);
  const { opportunities, rejected } = await read();
  mock.restoreAll();
  assert.equal(opportunities.length, 0);
  return rejected[0]!.reason;
}

beforeEach(() => mock.timers.enable({ apis: ['Date'], now: NOW }));
afterEach(() => {
  mock.timers.reset();
  mock.restoreAll();
});

test('an event becomes an opportunity, placed in its town', async () => {
  const o = await readOne();
  assert.equal(o.id, 'wellington-events:night-0');
  assert.equal(o.type, 'event');
  assert.equal(o.name, 'Invented Night');
  assert.equal(o.summary, 'An evening of invented songs & stories.');
  assert.deepEqual(o.tags, ['concert', 'family']);
  assert.deepEqual(o.place, {
    name: 'Invented Hall & Theatre, Wellington', lat: -41.29, lon: 174.78, exact: false, island: 'north',
  });
  assert.deepEqual(o.time, { kind: 'dated', slots: [{ start: '2027-03-12', end: '2027-03-12' }] });
  assert.equal(o.confirmed, true);
  assert.deepEqual(o.price, { kind: 'unknown' });
  assert.equal(o.details['Adresse'], '1 Invented Street');
  assert.match(String(o.details['Horaires']), /À vérifier/);
  assert.equal(o.source.site, 'WellingtonNZ');
  assert.equal(o.source.url, `${SITE}/visit/events/night-0`);
  assert.equal(o.officialUrl, 'https://example.org/night?a=1&b=2');
});

test('without a website, the booking page is the official one', async () => {
  assert.equal((await readOne({ website: null })).officialUrl, 'https://example.com/tickets');
});

test('categories: no double tag, an unknown one is kept as text, none is fine', async () => {
  const facts = { Date: '12 March 2027', 'Age restriction': '18+' };
  const o = await readOne({ categories: ['Arts &amp; Theatre', 'Comedy', 'Talks'], facts });
  assert.deepEqual(o.tags, ['theatre']);
  assert.equal(o.details['Genre'], 'Arts & Theatre, Comedy, Talks');
  assert.equal(o.details['Public'], '18+');
  assert.ok(!('Genre' in (await readOne({ categories: [] })).details));
});

const announced = (text: string, day: string) =>
  readOne({ event: { startDate: day, endDate: day }, facts: { Date: text } });

test('when only the month is known, the made-up day of the site is not used', async () => {
  const month = await announced('February 2027', '2027-02-28');
  assert.deepEqual(month.time, { kind: 'dated', slots: [{ start: '2027-02-01', end: '2027-02-28' }] });
  assert.equal(month.confirmed, false);
  assert.match(String(month.details['Date']), /que le mois/);

  const months = await announced('February to March 2028', '2028-03-31');
  assert.deepEqual(months.time, { kind: 'dated', slots: [{ start: '2028-02-01', end: '2028-03-31' }] });

  const summer = await announced('December 2027 to January 2028', '2028-01-31');
  assert.deepEqual(summer.time, { kind: 'dated', slots: [{ start: '2027-12-01', end: '2028-01-31' }] });
});

const SEASON = {
  event: { startDate: '2026-10-18', endDate: '2027-03-28' },
  facts: { Dates: '18 October 2026 – 28 March 2027', Venue: 'Invented Stadium and Invented Park' },
  categories: ['Sports'],
};

test('a season becomes the days of its matches still to come, with the programme', async () => {
  const o = await readOne({
    ...SEASON,
    sessions: [
      ['Home v North', '2 January 2027', 'Invented Park'],
      ['Home v East', '14 February 2027', 'Invented Park'],
      ['Home v &amp; West', '9 January 2027', 'Invented Park'],
    ],
  });
  assert.deepEqual(o.time, {
    kind: 'dated',
    slots: [{ start: '2027-01-09', end: '2027-01-09' }, { start: '2027-02-14', end: '2027-02-14' }],
  });
  assert.equal(o.confirmed, true);
  assert.ok(!('Date' in o.details));
  assert.equal(o.details['Programme'], '09/01 Home v & West · 14/02 Home v East');
  assert.equal(o.place.name, 'Invented Park, Wellington');
});

const show = (...sessions: string[][]) =>
  readOne({ ...SEASON, facts: { Dates: '7 – 8 March 2027', Venue: 'Various venues' }, sessions });

test('sessions of a show: one slot a day, venues named only when they differ', async () => {
  const same = await show(...['7', '7', '10'].map((day) => ['Invented Night', `${day} March 2027`, 'Hall']));
  assert.equal(same.time.kind === 'dated' && same.time.slots.length, 2);
  assert.ok(!('Programme' in same.details));
  assert.equal((await show(['Final', '7 March 2027', 'Hall'])).details['Programme'], '07/03 Final');
  const moved = await show(['Night', '7 March 2027', 'Hall'], ['Night', '8 March 2027', 'Theatre']);
  assert.equal(moved.details['Programme'], '07/03 Night (Hall) · 08/03 Night (Theatre)');
  assert.equal(moved.place.name, 'Various venues, Wellington');
});

test('a venue known to be in another town is placed there', async () => {
  const o = await readOne({ ...SEASON, address: null, sessions: [['Home v North', '16 January 2027', 'Porirua Park']] });
  assert.deepEqual([o.place.name, o.place.lat], ['Porirua Park', -41.13]);
});

test('a list without any date is not a programme; one that lacks a single date refuses the event', async () => {
  const other = await readOne({ sessions: [['Invented article', 'Read more']] });
  assert.deepEqual(other.time, { kind: 'dated', slots: [{ start: '2027-03-12', end: '2027-03-12' }] });
  const reason = await reasonFor(page({ ...SEASON, sessions: [['One', '14 March 2027'], ['Two', 'March 2027']] }));
  assert.match(reason, /séance sans date : « Two »/);
});

test('the badge tells a free event, or one called off', async () => {
  assert.deepEqual((await readOne({ badge: 'free <br/> event' })).price, { kind: 'free' });
  assert.deepEqual((await readOne({ badge: 'annual <br/> event' })).price, { kind: 'unknown' });
  site(page({ badge: 'cancelled' }), page({ event: { name: 'POSTPONED: Invented Night' } }), page());
  const { read: count, opportunities, rejected } = await read();
  assert.deepEqual([count, opportunities.length, rejected], [3, 1, []]);
});

test('a long period without its days is sure for an exhibition, to be checked for anything else', async () => {
  const run = { event: { startDate: '2027-01-02', endDate: '2027-01-25' }, facts: { Dates: '2 – 25 January 2027' } };
  const matches = await readOne({ ...run, categories: ['Sports'] });
  assert.equal(matches.confirmed, false);
  assert.deepEqual(matches.time, { kind: 'dated', slots: [{ start: '2027-01-02', end: '2027-01-25' }] });
  assert.equal((await readOne({ ...run, categories: ['Exhibitions'] })).confirmed, true);
  const weekend = { event: { startDate: '2027-03-12', endDate: '2027-03-14' }, facts: { Dates: '12 – 14 March 2027' } };
  assert.equal((await readOne(weekend)).confirmed, true);
});

async function placeOf(options: PageOptions) {
  const { name, lat } = (await readOne(options)).place;
  return [name, lat];
}

const at = (Venue: string) => ({ Date: '12 March 2027', Venue });

test('places: swapped postcode, other town, suburb, no venue', async () => {
  const swapped = { addressLocality: '6011', postalCode: 'Wellington' };
  assert.deepEqual(await placeOf({ facts: at('Invented Arena'), address: swapped }), ['Invented Arena, Wellington', -41.29]);
  const hutt = { addressLocality: 'Upper Hutt', postalCode: '5018' };
  assert.deepEqual(await placeOf({ facts: at('Invented Yard, Upper Hutt'), address: hutt }), ['Invented Yard, Upper Hutt', -41.12]);
  const suburb = { Date: '12 March 2027', Location: 'Newtown' };
  assert.deepEqual(await placeOf({ facts: suburb, address: null }), ['Newtown, Wellington', -41.31]);
  assert.deepEqual(await placeOf({ facts: { Date: '12 March 2027' }, address: null }), ['Wellington', -41.29]);
});

test('an event is refused with the reason when its place, its date or its data cannot be read', async () => {
  const region = page({ facts: { Date: '12 March 2027', Location: 'Wellington Region' }, address: null });
  assert.match(await reasonFor(region), /région, pas ville/);
  assert.match(await reasonFor(page({ facts: { Date: 'Opening soon' } })), /date illisible : « Opening soon »/);
  assert.match(await reasonFor(page({ facts: {} })), /date illisible/);
  assert.match(await reasonFor(page({ facts: { Date: '2027' } })), /date illisible/);
  assert.match(await reasonFor('<html></html>'), /page sans événement/);
});

const on = (day: string, text: string) => page({ event: { startDate: day, endDate: day }, facts: { Date: text } });

test('past events are left out, one that ends today is kept', async () => {
  site(on('2027-01-08', '8 January 2027'), on('2027-01-09', '9 January 2027'));
  const { read: count, opportunities, rejected } = await read();
  assert.deepEqual([count, opportunities.map((o) => o.id), rejected], [2, ['wellington-events:night-1'], []]);
});

test('a removed page is skipped, a few in error are counted, more stop the read', async () => {
  site(404, 500, page());
  const { read: count, opportunities, rejected } = await read();
  assert.deepEqual([count, opportunities.length], [2, 1]);
  assert.match(rejected[0]!.reason, /page de l’événement est en erreur/);
  mock.restoreAll();
  site(...Array.from({ length: 6 }, () => 500), page());
  await assert.rejects(read(), /HTTP 500/);
  mock.restoreAll();
  site(page(), 403);
  await assert.rejects(read(), /HTTP 403/);
});

test('a site map without events stops the read; a test reads only a few pages', async () => {
  site();
  await assert.rejects(read(), /Plan du site sans événements/);
  mock.restoreAll();
  const calls = site(...Array.from({ length: 30 }, () => page()));
  assert.equal((await read(20)).read, 10);
  assert.equal(calls.mock.callCount(), 13);
});
