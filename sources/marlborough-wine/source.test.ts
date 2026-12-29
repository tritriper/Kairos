import assert from 'node:assert/strict';
import { afterEach, beforeEach, mock, test } from 'node:test';
import { PlaceFinder } from '../../server/place-finder.ts';
import { readSource } from '../../server/reader.ts';
import { noRedaction } from '../../server/vault.ts';
import source from './source.ts';

/** Saturday 5 January 2030 in New Zealand, 13 hours ahead of UTC. */
const NOW = new Date('2030-01-04T20:00:00Z');
const SITE = 'https://www.marlboroughwinenz.com';

interface Item {
  name?: string;
  /** Instants, as in the link to Google Calendar. */
  dates?: string;
  venue?: string;
  location?: string;
  excerpt?: string;
  /** What its own page says, or an answer in error. */
  body?: string | Response;
}

/** An invented event, in the format of the list. */
function article(
  {
    name = 'Invented Tunes &amp; Tastings', dates = '20300119T040000Z/20300119T070000Z', venue = 'Invented Estate',
    location = '12 Invented Road, Renwick, Marlborough Region, 7271, New Zealand', excerpt = 'Songs &amp; stories.',
  }: Item,
  index: number,
): string {
  const place = location && `&location=${encodeURIComponent(location)}`;
  return `<article class="eventlist-event eventlist-event--upcoming">
    <a href="/cellar-door-events/invented-${index}" class="eventlist-column-thumbnail"><img alt=""></a>
    <h1 class="eventlist-title"><a href="/cellar-door-events/invented-${index}" class="eventlist-title-link">${name}</a></h1>
    <ul class="eventlist-meta event-meta">
      ${venue && `<li class="eventlist-meta-item eventlist-meta-address event-meta-item">
        ${venue}
        <a href="http://maps.google.com?q=x" class="eventlist-meta-address-maplink">(map)</a></li>`}
      <li><a href="http://www.google.com/calendar/event?action=TEMPLATE&text=x&dates=${dates}${place}">Google Calendar</a></li>
    </ul>
    ${excerpt && `<div class="eventlist-excerpt"><p>${excerpt}</p></div>`}
  </article>`;
}

const page = (body: string) => `<article><h1>Invented</h1>
  <div class="sqs-html-content" data-x="y"><p>${body}</p></div></article>
  <footer><div class="sqs-html-content"><a href="https://example.org/footer">Invented footer</a></div></footer>`;

const towns = [['Blenheim', -41.512, 173.958], ['Renwick', -41.51, 173.828]] as const;
const places = {
  finder: async () =>
    new PlaceFinder(
      towns.map(([name, lat, lon]) => ({
        name, kind: 'Town', isFormer: false, districts: ['Marlborough District'], lat, lon,
      })),
    ),
};
const { signal } = new AbortController();
const read = () => readSource({ ...source, pauseMs: 0 }, { secrets: {}, redact: noRedaction, places, signal });

/** Answers with the list, then with the page of each event. */
function site(...items: Item[]) {
  const list = `<div class="eventlist eventlist--upcoming">${items.map(article).join('')}</div>
    <div class="eventlist eventlist--past">${article({ name: 'Past Tunes' }, 99)}</div>`;
  return mock.method(globalThis, 'fetch', async (url: string | URL) => {
    if (String(url) === `${SITE}/cellar-door-events`) return new Response(list);
    const { body = '' } = items[Number(/invented-(\d+)$/.exec(String(url))![1])]!;
    return typeof body === 'string' ? new Response(page(body)) : body;
  });
}

async function readOne(item: Item = {}) {
  site(item);
  const { opportunities, rejected } = await read();
  mock.restoreAll();
  assert.deepEqual(rejected, []);
  return opportunities[0]!;
}

const slotsOf = ({ time }: Awaited<ReturnType<typeof readOne>>) => (time.kind === 'dated' ? time.slots : null);
const kindOf = async (name: string, excerpt = '') => {
  const { type, tags } = await readOne({ name, excerpt });
  return [type, ...tags];
};
const broken = () => new Response('broken', { status: 500 });

beforeEach(() => mock.timers.enable({ apis: ['Date'], now: NOW }));
afterEach(() => {
  mock.restoreAll();
  mock.timers.reset();
});

test('an event becomes an opportunity, placed in its town, with New Zealand hours', async () => {
  const excerpt = 'Songs &amp; stories. <a href="https://example.org/a?b=1&amp;c=2">Book</a>';
  const o = await readOne({ excerpt });
  assert.equal(o.id, 'marlborough-wine:invented-0');
  assert.equal(o.name, 'Invented Tunes & Tastings');
  assert.equal(o.summary, 'Songs & stories. Book');
  assert.deepEqual([o.type, ...o.tags], ['event', 'food-drink']);
  assert.deepEqual(o.place, {
    name: 'Invented Estate, Renwick', lat: -41.51, lon: 173.828, exact: false, island: 'south',
  });
  assert.deepEqual(slotsOf(o), [{ start: '2030-01-19T17:00', end: '2030-01-19T20:00' }]);
  assert.equal(o.confirmed, true);
  assert.deepEqual(o.price, { kind: 'unknown' });
  assert.deepEqual(o.details, { Adresse: '12 Invented Road' });
  assert.equal(o.source.url, `${SITE}/cellar-door-events/invented-0`);
  assert.equal(o.officialUrl, 'https://example.org/a?b=1&c=2');
});

test('only an event of several days needs its own page', async () => {
  const calls = site({}, { dates: '20300119T090000Z/20300119T130000Z' }, { dates: '20300119T060000Z/20300120T080000Z' });
  const { opportunities } = await read();
  assert.equal(calls.mock.callCount(), 2);
  assert.deepEqual(opportunities.map(slotsOf).slice(1), [
    [{ start: '2030-01-19T22:00', end: '2030-01-20T02:00' }],
    [
      { start: '2030-01-19', end: '2030-01-19' },
      { start: '2030-01-20', end: '2030-01-20' },
    ],
  ]);
  const { confirmed, details } = opportunities[2]!;
  assert.equal(confirmed, true);
  assert.equal(details.Horaires, 'À vérifier : début à 19:00 le premier jour, fin à 21:00 le dernier');
});

const daysIn = (o: Awaited<ReturnType<typeof readOne>>) => slotsOf(o)?.map(({ start }) => start);

test('several nights in a row end after midnight, without one too many', async () => {
  assert.deepEqual(daysIn(await readOne({ dates: '20300118T070000Z/20300119T130000Z' })), ['2030-01-18', '2030-01-19']);
  // From half past midnight to half past one the next day: not a night.
  const o = await readOne({ dates: '20300118T113000Z/20300119T123000Z' });
  assert.deepEqual(daysIn(o), ['2030-01-19', '2030-01-20']);
});

test('from three days on, only the period is given, to be confirmed', async () => {
  const o = await readOne({ dates: '20300118T040000Z/20300121T040000Z', body: 'On 18 January and 21 January.' });
  assert.deepEqual(slotsOf(o), [{ start: '2030-01-18', end: '2030-01-21' }]);
  assert.equal(o.confirmed, false);
});

/** Tuesday 1 January to Tuesday 5 March 2030, 17:00 to 19:00. */
const SERIES = '20300101T040000Z/20300305T060000Z';

test('the dates of a series are read in its page, without the past ones, and are to be checked', async () => {
  const texts = [
    'On Tuesday January 1st, 8 Feb. 2030 and March 5th.', 'Jan 1: jazz. 8th February: folk. 5 March 2030: rock.',
    'January 1st, 9am to 11am - Invented Duo February 8th, 1pm March 5th',
  ];
  for (const body of texts) {
    const o = await readOne({ dates: SERIES, body });
    assert.deepEqual(daysIn(o), ['2030-02-08', '2030-03-05']);
    assert.equal(o.confirmed, false);
    assert.deepEqual([o.details.Dates, o.details.Horaires], [
      'À vérifier : lues dans le texte du site', 'À vérifier : début à 17:00 le premier jour, fin à 19:00 le dernier',
    ]);
    assert.equal(o.summary, body);
    assert.equal(o.officialUrl, null);
  }
});

test('« the first Tuesday of every month » gives its dates', async () => {
  const o = await readOne({ dates: SERIES, body: 'The first Tuesday of every month, January 2030 – March 2030.' });
  assert.deepEqual(daysIn(o), ['2030-02-05', '2030-03-05']);
  assert.equal(o.confirmed, false);
});

test('a text that says more than a list of dates is never read as one', async () => {
  const texts = [
    'Once a month from 1 January to 5 March.',
    'Every week, 1 January – 5 March.',
    'Every week. Opens on 1 January and ends on 5 March.',
    'January 1, 8, 15 and March 5.',
    '1, 8 and 15 January, 5 March.',
    '1 January, 8 February and 5 March. Early bird until 20 January.',
    '1 January, 8 February and 5 March. Tickets on sale from noon on 20 January.',
    '1 January, 8 February (cancelled), 5 March.',
    'The first Tuesday of every month, except 5 February.',
    'Every Tuesday from Tuesday 1 January to Tuesday 5 March. Matariki special Friday 8 February.',
    '1 January, 8 February and 5 March. Register before Friday 1 February.',
    '1 January, 8 February and 5 March. No session on 5 February.',
  ];
  for (const body of texts) {
    const o = await readOne({ dates: SERIES, body });
    assert.deepEqual([body, o.confirmed, slotsOf(o)], [body, false, [{ start: '2030-01-01', end: '2030-03-05' }]]);
  }
  const wineries = await readOne({ dates: SERIES, body: '1 January and 5 March. Meet 12 Marlborough wineries; 10 may come.' });
  assert.equal(slotsOf(wineries)?.length, 1);
});

test('a series without clear dates is to be confirmed', async () => {
  const vague = await readOne({ dates: SERIES, body: 'Once a month. Book before 20 January, or on 3 February.' });
  assert.deepEqual(slotsOf(vague), [{ start: '2030-01-01', end: '2030-03-05' }]);
  assert.equal(vague.confirmed, false);
  assert.match(String(vague.details.Dates), /que la période/);
  const weekly = await readOne({ name: 'Invented Tuesdays', dates: SERIES, body: '' });
  assert.equal(slotsOf(weekly)?.length, 9);
  assert.equal(daysIn(weekly)?.[0], '2030-01-08');
  assert.equal(weekly.confirmed, false);
  assert.equal(weekly.summary, 'Songs & stories.');
});

test('hours left blank in the form are to be confirmed', async () => {
  const o = await readOne({ dates: '20300119T105900Z/20300119T115900Z' });
  assert.deepEqual(slotsOf(o), [{ start: '2030-01-19', end: '2030-01-19' }]);
  assert.equal(o.confirmed, false);
  assert.equal(o.details.Horaires, 'À vérifier : le site ne les donne pas');
  const days = await readOne({ dates: '20300118T105900Z/20300120T115900Z', body: '' });
  assert.deepEqual([days.confirmed, days.details.Horaires], [false, 'À vérifier : le site ne les donne pas']);
  assert.equal(slotsOf(await readOne({ dates: '20300118T110000Z/20300119T105900Z' }))?.[0]?.start, '2030-01-19');
  assert.equal(slotsOf(await readOne({ dates: '20300118T110000Z/20300119T110000Z' }))?.[0]?.start, '2030-01-19');
});

test('an end at the last minute of the day is unknown, one before the start is refused', async () => {
  assert.deepEqual(slotsOf(await readOne({ dates: '20300119T040000Z/20300119T105900Z' })), [
    { start: '2030-01-19T17:00', end: null },
  ]);
  site({ dates: '20300119T040000Z/20300119T020000Z' });
  assert.match((await read()).rejected[0]!.reason, /fin avant le début/);
});

test('a place that is not given is said, never shown as the office of the organisation', async () => {
  const office = '85 Budge Street, Blenheim, Marlborough, 7201, New Zealand';
  for (const location of ['', 'Marlborough', 'Marlborough, 7201, New Zealand', office]) {
    const o = await readOne({ location, venue: location === office ? 'Wine Marlborough' : 'Marlborough' });
    assert.equal(o.place.name, 'Marlborough');
    assert.equal(o.place.exact, false);
    assert.deepEqual(o.details, { Lieu: 'À vérifier : le site ne le donne pas' });
  }
  const o = await readOne({ location: 'Marlborough, New Zealand' });
  assert.equal(o.place.name, 'Invented Estate, Marlborough');
  assert.deepEqual(o.details, { Adresse: 'À vérifier : le site ne la donne pas' });
});

test('an area missing from the official names is placed at the closest town, an unknown one is refused', async () => {
  const { place } = await readOne({ location: '3 Invented Road, Hawkesbury, Marlborough Region, 7272, New Zealand' });
  assert.deepEqual([place.name, place.lat], ['Invented Estate, Hawkesbury', -41.51]);
  site({ location: '3 Invented Road, Inventedville, Marlborough, 7272, New Zealand' });
  assert.match((await read()).rejected[0]!.reason, /ville introuvable/);
});

test('a venue named like the event is left out', async () => {
  assert.equal((await readOne({ venue: 'Invented Tunes &amp; Tastings' })).place.name, 'Renwick');
});

test('another agenda is not the page of the organiser', async () => {
  const excerpt = '<a href="https://www.eventfinda.co.nz/2030/invented">Tickets</a>';
  assert.equal((await readOne({ excerpt })).officialUrl, null);
});

test('concerts, films, workshops and races are told apart', async () => {
  assert.deepEqual(await kindOf('Invented Evening', 'Live music and techno.'), ['event', 'food-drink', 'concert', 'electronic']);
  assert.deepEqual(await kindOf('Invented Movie Night', 'With live music.'), ['event', 'food-drink', 'film']);
  assert.deepEqual(await kindOf('Invented Movie Marathon'), ['event', 'food-drink', 'film']);
  assert.deepEqual(await kindOf('Paint and Sip'), ['event', 'food-drink', 'workshop']);
  assert.deepEqual(await kindOf('Invented Festival'), ['event', 'food-drink', 'festival']);
  assert.deepEqual(await kindOf('Invented Half Marathon', 'Live music.'), ['race', 'official-race']);
});

test('a cancelled event is left out, one whose text speaks of it is to be confirmed', async () => {
  site({ name: 'CANCELLED - Invented Tunes' }, { name: 'Invented Tunes (canceled)' });
  const { opportunities, rejected } = await read();
  assert.deepEqual([opportunities, rejected], [[], []]);
  mock.restoreAll();
  assert.equal((await readOne({ excerpt: 'This event has been cancelled.' })).confirmed, false);
});

test('a page in error is refused alone, a removed one is skipped, a site that is down fails', async () => {
  const removed = new Response('gone', { status: 404 });
  site({}, { dates: SERIES, body: broken() }, { dates: SERIES, body: removed });
  const { opportunities, rejected } = await read();
  assert.equal(opportunities.length, 1);
  assert.equal(rejected.length, 1);
  assert.equal(rejected[0]!.reason, 'lecture impossible : la page de l’événement est en erreur');
  mock.restoreAll();
  site(...[1, 2, 3].map(() => ({ dates: SERIES, body: broken() })));
  await assert.rejects(read());
});

test('a list that is empty or has changed fails', async () => {
  site();
  await assert.rejects(read(), /sans événements à venir/);
  mock.restoreAll();
  site({ dates: '' });
  await assert.rejects(read(), /la page a changé/);
});
