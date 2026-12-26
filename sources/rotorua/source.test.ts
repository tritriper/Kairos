import assert from 'node:assert/strict';
import { afterEach, beforeEach, mock, test } from 'node:test';
import { PlaceFinder } from '../../server/place-finder.ts';
import { readSource } from '../../server/reader.ts';
import { noRedaction } from '../../server/vault.ts';
import source from './source.ts';

/** Saturday 4 May 2030 in New Zealand. */
const NOW = new Date('2030-05-03T20:00:00Z');

interface Page {
  name?: string;
  /** The first one is under the title, all of them are in the window « Date and times » when there are several. */
  times?: string[];
  location?: string;
  ticket?: string;
  category?: string | null;
  text?: string;
}

const fact = (label: string, value: string) => `<div class="event-detail__meta-item">
  <h2 class="event-detail__meta-label h6">${label}</h2>
  <p class="event-detail__meta-value p3">${value}</p></div>`;

/** An invented event, in the format of the real page. */
function page({
  name = 'Invented Brass &amp; Friends', times = ['8th Jun 2030 - 6:00pm - 9:30pm'],
  location = 'Invented Hall&#xA;12 Invented Street&#xA;Inventedville&#xA;Rotorua 3010', ticket = 'Paid',
  category = 'Music', text = 'Songs &amp; stories.',
}: Page = {}): string {
  return `<nav><a href="/visit/events">Events</a></nav>
    <h1 class="hero-v2__heading h2">${name}</h1>
    ${fact('Date &amp; Time', times[0] ?? '')}${fact('Location', location)}${fact('Ticket Type', ticket)}
    <a href="https://example.org/tickets" class="event-detail__link">Buy tickets</a>
    <div class="event-detail__description">
      <p>${text}</p>
    </div>
    <a href="https://example.org/brass?a=1&amp;b=2"
       class="btn-v2" target="_blank">View event site</a>
    ${times.length > 1 ? `<dialog id="event-times-dialog" class="x"><h2>Date and times</h2>
      ${times.map((time) => `<p class="p3">${time}</p>`).join('\n')}</dialog>` : ''}
    ${category === null ? '' : `<a class="x"
      href="/visit/events?category=${encodeURIComponent(category)}">See all</a>`}
    <article><h3>Another event</h3><p class="featured-events__date p3">1 May 2030</p></article>`;
}

const places = {
  finder: async () =>
    new PlaceFinder([
      { name: 'Rotorua', kind: 'City', isFormer: false, districts: ['Rotorua District'], lat: -38.137, lon: 176.251 },
    ]),
};
const { signal } = new AbortController();
const read = (limit?: number) =>
  readSource({ ...source, pauseMs: 0 }, { secrets: {}, redact: noRedaction, places, signal, ...(limit && { limit }) });

const SITE = 'https://www.rotoruanz.com';

/** Answers with the site map, then with one page after the other. */
function site(...pages: (string | Response)[]) {
  const paths = ['visit/events', 'visit/events/submit-an-event', 'visit/events/a/b', 'visit/walks/c'];
  const siteMap = [...paths, ...pages.map((_, i) => `visit/events/invented-${i + 1}`)]
    .map((path) => `<url><loc>${SITE}/${path}</loc></url>`)
    .join('');
  return mock.method(globalThis, 'fetch', async (url: string | URL) => {
    if (String(url).endsWith('/sitemap.xml')) return new Response(siteMap);
    const answer = pages[Number(/invented-(\d+)$/.exec(String(url))![1]) - 1]!;
    return typeof answer === 'string' ? new Response(answer) : answer;
  });
}

async function readOne(changes?: Page) {
  site(page(changes));
  const { opportunities, rejected } = await read();
  mock.restoreAll();
  assert.deepEqual(rejected, []);
  return opportunities[0]!;
}

const slotsOf = async (...times: string[]) => {
  const { time } = await readOne({ times });
  return time.kind === 'dated' && time.slots;
};
const kindOf = async (changes: Page) => {
  const { type, tags } = await readOne(changes);
  return [type, ...tags];
};
const broken = () => new Response('broken', { status: 500 });

beforeEach(() => mock.timers.enable({ apis: ['Date'], now: NOW }));
afterEach(() => {
  mock.restoreAll();
  mock.timers.reset();
});

test('an event becomes an opportunity, placed in its town', async () => {
  const o = await readOne();
  assert.equal(o.id, 'rotorua:invented-1');
  assert.equal(o.type, 'event');
  assert.equal(o.name, 'Invented Brass & Friends');
  assert.equal(o.summary, 'Songs & stories.');
  assert.deepEqual(o.tags, ['concert']);
  assert.deepEqual(o.place, {
    name: 'Invented Hall, Rotorua', lat: -38.137, lon: 176.251, exact: false, island: 'north',
  });
  assert.deepEqual(o.time, { kind: 'dated', slots: [{ start: '2030-06-08T18:00', end: '2030-06-08T21:30' }] });
  assert.deepEqual(o.price, { kind: 'paid', min: null, max: null });
  assert.deepEqual(o.details, { Adresse: '12 Invented Street' });
  assert.equal(o.source.url, `${SITE}/visit/events/invented-1`);
  assert.equal(o.officialUrl, 'https://example.org/brass?a=1&b=2');
});

test('every way to write a date is read', async () => {
  assert.deepEqual(await slotsOf('12 June 2030 7:30pm'), [{ start: '2030-06-12T19:30', end: null }]);
  assert.deepEqual(await slotsOf('12th Jun, 2030 - 9am–3:30pm'), [
    { start: '2030-06-12T09:00', end: '2030-06-12T15:30' },
  ]);
  assert.deepEqual(await slotsOf('30th Jun 2030 10.15pm - 2.30am'), [
    { start: '2030-06-30T22:15', end: '2030-07-01T02:30' },
  ]);
  assert.deepEqual(await slotsOf('7th June 2030 8.30pm - late'), [{ start: '2030-06-07T20:30', end: null }]);
});

test('several dates are the slots of one event, without the past ones', async () => {
  assert.deepEqual(await slotsOf('3rd May 2030 7pm', '4th May 2030 7pm', '5th May 2030 2pm - 4pm'), [
    { start: '2030-05-04T19:00', end: null },
    { start: '2030-05-05T14:00', end: '2030-05-05T16:00' },
  ]);
  site(page({ times: ['3rd May 2030 7pm'] }));
  assert.deepEqual((await read()).opportunities, []);
});

test('missing hours are said, and words next to the hours are kept', async () => {
  const unknown = await readOne({ times: ['1st June 2030'] });
  assert.deepEqual(unknown.time, { kind: 'dated', slots: [{ start: '2030-06-01', end: '2030-06-01' }] });
  assert.equal(unknown.details.Horaires, 'À vérifier : le site ne les donne pas');
  const market = await readOne({
    name: 'Invented Tuesday Market', category: null,
    times: ['Tuesday 4 June 2030, 1pm–3pm (rain or shine)', 'Tuesday 11 June 2030, 1pm–3pm (rain or shine)'],
  });
  assert.equal(market.type, 'market');
  assert.equal(market.details.Horaires, '1pm–3pm (rain or shine)');
  assert.deepEqual(market.time.kind === 'dated' && market.time.slots[1], {
    start: '2030-06-11T13:00', end: '2030-06-11T15:00',
  });
});

test('a date in another form is refused, never guessed', async () => {
  const periods = [
    '12 - 14 June 2030', '12 June 2030 - 14 June 2030', '12 June 2030 to Friday 14th June', 'Every Friday', '12 Smarch 2030',
  ];
  site(...periods.map((time) => page({ times: [time] })));
  const { opportunities, rejected } = await read();
  assert.deepEqual(opportunities, []);
  assert.deepEqual(rejected.map(({ reason }) => reason), periods.map((time) => `lecture impossible : date illisible : « ${time} »`));
});

test('the price is that of an adult', async () => {
  const text = 'Prices: child $7, adult $11, group of five $38. Cushions are $2.';
  assert.deepEqual((await readOne({ text })).price, { kind: 'paid', min: 11, max: 11 });
  const twoDays = 'Matinee: adults: $12, children $6. Evening: adults $17, children $6.';
  assert.deepEqual((await readOne({ text: twoDays })).price, { kind: 'paid', min: 12, max: 17 });
  assert.deepEqual((await readOne({ ticket: 'Free' })).price, { kind: 'free' });
  assert.deepEqual((await readOne({ ticket: '' })).price, { kind: 'unknown' });
});

test('races, shows and sport to watch are told apart', async () => {
  const category = 'Sports and Recreation';
  assert.deepEqual(await kindOf({ category, text: 'A trail run of 10km.' }), ['race', 'official-race', 'trail']);
  assert.deepEqual(await kindOf({ category: null, name: 'Invented Marathon' }), ['race', 'official-race']);
  assert.deepEqual(await kindOf({ category, name: 'Invented Walking Festival', text: 'A 42km marathon.' }), ['event']);
  assert.deepEqual(await kindOf({ category, location: 'Invented Speedway&#xA;Rotorua' }), ['event', 'spectator-sport']);
  assert.deepEqual(await kindOf({ category: 'Performing Arts', text: 'Championship dancers.' }), ['event', 'theatre']);
  assert.deepEqual(await kindOf({ text: 'A summer festival.' }), ['event', 'concert', 'festival']);
  assert.deepEqual(await kindOf({ category: null, text: 'Mixes theatre and music.' }), ['event', 'theatre']);
  assert.deepEqual(await kindOf({ category: 'Kaupapa Māori' }), ['event', 'heritage']);
});

test('an event cancelled or online is left out', async () => {
  site(page({ name: 'CANCELLED - Invented Brass' }), page({ location: 'Online' }));
  const { opportunities, rejected } = await read();
  assert.deepEqual([opportunities, rejected], [[], []]);
});

test('a venue without its address is in Rotorua', async () => {
  assert.equal((await readOne({ location: 'Invented Hall' })).place.name, 'Invented Hall, Rotorua');
  assert.equal((await readOne({ location: '' })).place.name, 'Rotorua');
});

test('a page in error is refused alone, a removed one is skipped', async () => {
  site(page(), broken(), new Response('gone', { status: 404 }), '<h1>Something else</h1>');
  const { opportunities, rejected } = await read();
  assert.equal(opportunities.length, 1);
  assert.deepEqual(rejected.map(({ reason }) => reason), [
    'lecture impossible : la page de l’événement est en erreur', 'lecture impossible : page sans événement',
  ]);
});

test('a site that is down, or without events, fails', async () => {
  site(page(), broken(), broken(), broken(), broken());
  await assert.rejects(read());
  mock.restoreAll();
  site();
  await assert.rejects(read(), /Plan du site sans événements/);
});

test('a test reads a few pages only', async () => {
  const calls = site(...Array.from({ length: 15 }, () => page()));
  await read(50);
  assert.equal(calls.mock.callCount(), 11);
});
