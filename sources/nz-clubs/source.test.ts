import assert from 'node:assert/strict';
import { afterEach, mock, test } from 'node:test';
import { readSource } from '../../server/reader.ts';
import { noRedaction } from '../../server/vault.ts';
import source from './source.ts';

const { signal } = new AbortController();
const SITE = 'https://nzclubs.co.nz';

/** Invented clubs, in the format of the site. */
const list = (slugs: string[], announced = slugs.length) =>
  `<a href="/list-my-club"></a><h3>Clubs (<!-- -->${announced}<!-- -->)</h3>${slugs.map((slug) => `<a href="/clubs/${slug}">View</a>`).join('')}`;
const run = (startDate: string, venue = 'Pukeko Reserve', more: object = {}) => ({
  '@type': 'Event', name: 'Weekly run', description: 'A run around an invented lake.', startDate,
  eventStatus: 'https://schema.org/EventScheduled', location: { '@type': 'Place', name: venue }, ...more,
});
const day = (date: string, venue: string) => run(`${date}T08:00:00.000+13:00`, venue);
const club = (runs: object[] = [], more: object = {}) => {
  const data = {
    '@type': 'LocalBusiness', '@id': `${SITE}/clubs/pukeko#club`, name: 'Pukeko Run Club', description: 'Runs &amp; coffee.', email: 'someone@example.org',
    address: { addressLocality: 'Taupō', addressRegion: 'Waikato' }, geo: { latitude: -38.7, longitude: 176.1 }, ...more,
  };
  return `<script type="application/ld+json">${JSON.stringify({ '@graph': [{ '@type': 'WebSite', '@id': `${SITE}/#website` }, data, ...runs] })}</script>`;
};

async function read(pages: Record<string, string | number>, limit?: number) {
  mock.method(globalThis, 'fetch', async (url: string) => {
    const page = pages[new URL(url).pathname.split('/').at(-1)!] ?? 404;
    return typeof page === 'number' ? new Response('', { status: page }) : new Response(page);
  });
  return readSource({ ...source, pauseMs: 0 }, { secrets: {}, redact: noRedaction, signal, ...(limit ? { limit } : {}) });
}
const readClub = async (page: string) => (await read({ running: list(['pukeko']), pukeko: page })).opportunities[0];
afterEach(() => mock.restoreAll());

test('a club becomes a social run, with the hours of New Zealand in summer and in winter', async () => {
  const o = await readClub(club([run('2030-07-10T18:00:00.000+12:00'), run('2030-02-06T18:00:00.000+13:00')]));
  assert.deepEqual([o!.id, o!.type, o!.tags, o!.name], ['nz-clubs:pukeko', 'race', ['social-run'], 'Pukeko Run Club']);
  assert.deepEqual([o!.summary, o!.price, o!.details], ['Runs & coffee.', { kind: 'unknown' }, { 'Rendez-vous': 'Pukeko Reserve' }]);
  assert.deepEqual([o!.place.name, o!.place.exact], ['Taupō, Waikato', false]);
  assert.deepEqual(o!.time, { kind: 'dated', slots: [{ start: '2030-02-06T18:00', end: null }, { start: '2030-07-10T18:00', end: null }] });
  assert.equal(o!.source.url, `${SITE}/clubs/pukeko`);
  assert.doesNotMatch(JSON.stringify(o), /example\.org/);
});

test('a parkrun is free and 5 km long', async () => {
  const free = run('2030-02-09T08:00:00.000+13:00', undefined, { description: 'Free weekly run' });
  const o = await readClub(club([free], { name: 'Pukeko parkrun' }));
  assert.deepEqual([o!.price, o!.details.Distances], [{ kind: 'free' }, '5 km']);
});

test('a club without dates has unknown hours, and a cancelled run is left out', async () => {
  assert.deepEqual((await readClub(club()))!.time, { kind: 'recurring', hours: null });
  const cancelled = run('2030-02-06T18:00:00.000+13:00', undefined, { eventStatus: 'https://schema.org/EventCancelled' });
  assert.deepEqual((await readClub(club([cancelled])))!.time, { kind: 'recurring', hours: null });
});

test('a street number is not a town', async () => {
  assert.equal((await readClub(club([], { address: { addressLocality: '12', addressRegion: 'Waikato' } })))!.place.name, 'Waikato');
});

test('the sheet that gathers all the parkruns is left out', async () => {
  assert.equal(await readClub(club([day('2030-02-09', 'Lake'), day('2030-02-09', 'Hill')])), undefined);
  // Two groups may leave from one place at the same hour.
  const wandering = await readClub(club([day('2030-02-09', 'Lake'), day('2030-02-09', 'Lake'), day('2030-02-16', 'Hill')]));
  assert.equal(wandering!.details['Rendez-vous'], 'Lake ; Hill');
});

test('a missing page does not hold back the others, a site that has changed does', async () => {
  const { opportunities } = await read({ running: list(['gone', 'pukeko']), pukeko: club() });
  assert.equal(opportunities.length, 1);
  await assert.rejects(read({ running: list(['pukeko']), pukeko: '<html></html>' }), /pas comprise/);
  await assert.rejects(read({ running: list(['a', 'b', 'c', 'd', 'e', 'f']) }));
});

test('an incomplete list is an error', async () => {
  await assert.rejects(read({ running: list(['pukeko'], 2), pukeko: club() }), /Liste incomplète/);
  await assert.rejects(read({ running: '<html></html>' }), /Liste incomplète/);
});

test('« Tester » reads a few clubs only', async () => {
  assert.equal((await read({ running: list(['pukeko', 'gone']), pukeko: club() }, 1)).opportunities.length, 1);
});
