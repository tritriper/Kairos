import assert from 'node:assert/strict';
import { afterEach, mock, test } from 'node:test';
import { PlaceFinder } from '../../server/place-finder.ts';
import { readSource } from '../../server/reader.ts';
import { noRedaction } from '../../server/vault.ts';
import source from './source.ts';

/** An invented event, in the format of the real page. */
function page(changes: Record<string, unknown> = {}, dates: Record<string, string> = {}): string {
  const data = {
    recid: '7',
    title: 'Invented Folk &#8211; Night',
    description: '<p>Songs &amp; stories.</p>',
    categories: [{ catName: 'Music, Festivals & Gigs' }, { catName: 'Family Friendly' }],
    latitude: -46.1,
    longitude: 168.93,
    city: 'Gore',
    location: 'Invented Hall',
    times: '7.30pm',
    recurType: 0,
    admission: 'Adults $20, children free',
    linkUrl: 'https://example.org/folk',
    email: 'someone@example.org',
    past: false,
    expired: false,
    udfs: [
      { name: 'Ticketing', value_string: 'Ticketed Event' },
      { name: 'Audience', value_string: 'All ages' },
      { name: 'Name', value_string: 'Someone Invented' },
    ],
    ...changes,
  };
  const event = { '@type': 'Event', startDate: '2030-02-02', endDate: '2030-02-02', ...dates };
  return [
    '<script>', `\t\tvar data = ${JSON.stringify(data)};`, '\t\tvar startDate = "2 Feb 2030";', '</script>',
    `<script type="application/ld+json">${JSON.stringify({ '@graph': [event] })}</script>`,
  ].join('\r\n');
}

const siteMap = (count: number) =>
  Array.from({ length: count }, (_, i) => `<url><loc>https://southlandnz.com/event/invented/${i + 1}/</loc></url>`)
    .concat('<url><loc>https://southlandnz.com/events/</loc></url>')
    .join('');

const places = {
  finder: async () =>
    new PlaceFinder([
      { name: 'Gore', kind: 'Town', isFormer: false, districts: ['Gore District'], lat: -46.1, lon: 168.94 },
      { name: 'Riverton/Aparima', kind: 'Town', isFormer: false, districts: ['Southland District'], lat: -46.36, lon: 168 },
    ]),
};
const { signal } = new AbortController();
const read = (limit?: number) =>
  readSource({ ...source, pauseMs: 0 }, { secrets: {}, redact: noRedaction, places, signal, ...(limit && { limit }) });

/** Answers with the site map, then with one page after the other. */
function site(...pages: (string | Response)[]) {
  return mock.method(globalThis, 'fetch', async (url: string | URL) => {
    if (String(url).endsWith('/sitemap.xml')) return new Response(siteMap(pages.length));
    const answer = pages[Number(/(\d+)\/$/.exec(String(url))![1]) - 1]!;
    return typeof answer === 'string' ? new Response(answer) : answer;
  });
}

async function readOne(changes?: Record<string, unknown>, dates?: Record<string, string>) {
  site(page(changes, dates));
  const { opportunities, rejected } = await read();
  mock.restoreAll();
  assert.deepEqual(rejected, []);
  return opportunities[0]!;
}

const priced = async (admission: string | undefined, ticketing: string) =>
  (await readOne({ admission, udfs: [{ name: 'Ticketing', value_string: ticketing }] })).price;

afterEach(() => mock.restoreAll());

test('an event becomes an opportunity, without the contacts of the organiser', async () => {
  const o = await readOne();
  assert.equal(o.id, 'southland:7');
  assert.equal(o.type, 'event');
  assert.equal(o.name, 'Invented Folk – Night');
  assert.equal(o.summary, 'Songs & stories.');
  assert.deepEqual(o.tags, ['family', 'concert']);
  assert.deepEqual(o.place, { name: 'Invented Hall, Gore', lat: -46.1, lon: 168.93, exact: true, island: 'south' });
  assert.deepEqual(o.time, { kind: 'dated', slots: [{ start: '2030-02-02T19:30', end: null }] });
  assert.deepEqual(o.price, { kind: 'paid', min: 20, max: 20 });
  assert.equal(o.source.url, 'https://southlandnz.com/event/invented/1/');
  assert.equal(o.officialUrl, 'https://example.org/folk');
  assert.doesNotMatch(JSON.stringify(o), /someone/i);
});

test('what the organiser leaves empty stays unknown', async () => {
  const o = await readOne({
    description: '', times: undefined, admission: undefined, linkUrl: 'not a link', location: undefined, udfs: undefined,
  });
  assert.equal(o.summary, null);
  assert.equal(o.officialUrl, null);
  assert.deepEqual(o.price, { kind: 'unknown' });
  assert.deepEqual(o.details, {});
  assert.deepEqual(o.place, { name: 'Gore', lat: -46.1, lon: 168.94, exact: false, island: 'south' });
});

test('a position far from the town, or without a real venue, gives way to the town', async () => {
  const far = await readOne({ latitude: -40.9, longitude: 174.9 });
  assert.deepEqual([far.place.name, far.place.lat, far.place.exact], ['Invented Hall, Gore', -46.1, false]);
  const elsewhere = await readOne({ location: 'Invercargill', city: 'Aparima/Riverton' });
  assert.deepEqual([elsewhere.place.name, elsewhere.place.lat, elsewhere.place.exact], ['Aparima', -46.36, false]);
});

test('a position also given to an event without a venue is that of the town, not of the venue', async () => {
  site(page(), page({ recid: '8', location: 'Gore', latitude: -46.10000001 }), page({ recid: '9', longitude: 168.95 }));
  const { opportunities } = await read();
  assert.deepEqual(opportunities.map((o) => [o.place.name, o.place.exact]), [
    ['Invented Hall, Gore', false], ['Gore', false], ['Invented Hall, Gore', true],
  ]);
});

test('amounts win over the « Free » box', async () => {
  assert.deepEqual(await priced('$43 a seat', 'Free'), { kind: 'paid', min: 43, max: 43 });
  assert.deepEqual(await priced('$1,150-1,300', 'Ticketed Event'), { kind: 'paid', min: 1150, max: 1300 });
  assert.deepEqual(await priced('Koha welcome', 'Free'), { kind: 'free' });
  assert.deepEqual(await priced(undefined, 'Free'), { kind: 'free' });
  assert.deepEqual(await priced('Free entry', 'Registration Required'), { kind: 'free' });
  for (const family of ['Family $50 - 2 adults, 3 children', 'Family $50-2 adults']) {
    assert.deepEqual(await priced(family, 'Ticketed Event'), { kind: 'paid', min: 50, max: 50 }, family);
  }
  for (const admission of ['Gold coin donation', 'Children under 12 free', 'Not free']) {
    assert.deepEqual(await priced(admission, 'Ticketed Event'), { kind: 'unknown' }, admission);
  }
});

test('markets have their type; business training and past events are left out', async () => {
  const market = await readOne({ categories: [{ catName: 'Markets' }, { catName: 'Food & Drink' }] });
  assert.equal(market.type, 'market');
  const show = await readOne({ categories: [{ catName: 'Markets' }, { catName: 'Sports & Outdoors' }] });
  assert.equal(show.type, 'event');

  const training = page({ categories: [{ catName: 'Business Development, Networking & Training' }] });
  site(training, page({ past: true }));
  const { read: count, opportunities, rejected } = await read();
  assert.deepEqual([count, opportunities.length, rejected.length], [2, 0, 0]);
});

test('a page removed since the site map was made is skipped, any other error stops the read', async () => {
  site(new Response('gone', { status: 404 }), page());
  assert.equal((await read()).opportunities.length, 1);
  mock.restoreAll();
  site(page(), new Response('broken', { status: 500 }));
  await assert.rejects(read(), /HTTP 500/);
});

test('a page without its event is refused; a line separator in a text is no problem', async () => {
  site('<html></html>', page({ description: 'One\u2028two' }));
  const { opportunities, rejected } = await read();
  assert.match(rejected[0]!.reason, /page sans événement/);
  assert.equal(opportunities[0]!.summary, 'One two');
});

test('a site map without events stops the read; a test reads only a few pages', async () => {
  site();
  await assert.rejects(read(), /Plan du site sans événements/);
  mock.restoreAll();
  const calls = site(...Array.from({ length: 30 }, (_, i) => page({ recid: String(i) })));
  assert.equal((await read(20)).read, 10);
  assert.equal(calls.mock.callCount(), 11);
});
