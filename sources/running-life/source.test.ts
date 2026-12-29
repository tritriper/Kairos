import assert from 'node:assert/strict';
import { afterEach, mock, test } from 'node:test';
import { readSource } from '../../server/reader.ts';
import { noRedaction } from '../../server/vault.ts';
import source from './source.ts';

const { signal } = new AbortController();
const SITE = 'https://running.life/en/event/';

/** An invented race, in the format of the page. */
const event = (path: string, startDate: string, endDate = startDate, more: object = {}) => ({
  '@type': 'SportsEvent', name: 'Pukeko Run', description: 'A run around an invented lake.', url: SITE + path, startDate, endDate,
  eventStatus: 'https://schema.org/EventScheduled',
  location: { '@type': 'Place', name: 'Taupō', address: { addressRegion: 'Waikato Region' }, geo: { latitude: -38.7, longitude: 176.1 } },
  ...more,
});
const label = (kind: string, text: string) => `<a href="#" class="label-${kind}">\n ${text}</a>`;
const card = (path: string, ...labels: string[]) => `<div class="padding-x" data-race="1" data-race-url="${SITE}${path}">${labels.join('<!-- -->')}</div>`;

/** An invented page of the calendar. */
const page = (events: ReturnType<typeof event>[], cards = events.map(({ url }) => card(url.slice(SITE.length))), next?: number) =>
  `<script type="application/ld+json">{"@type":"BreadcrumbList"}</script>
   ${events.length > 0 ? `<script type="application/ld+json">${JSON.stringify({ '@type': 'ItemList', itemListElement: events.map((item) => ({ item })) })}</script>` : ''}
   ${cards.join('')} ${next ? `<a href="https://running.life/running-calendar/new-zealand?page=${next}">` : ''}`;

async function read(pages: string[], limit?: number) {
  const calls = mock.method(globalThis, 'fetch', async (url: string) => new Response(pages[Number(new URL(url).searchParams.get('page') ?? 1) - 1]));
  const result = await readSource({ ...source, pauseMs: 0 }, { secrets: {}, redact: noRedaction, signal, ...(limit ? { limit } : {}) });
  return { ...result, calls: calls.mock.callCount() };
}
afterEach(() => mock.restoreAll());

test('a race of the calendar becomes an opportunity', async () => {
  const labels = [label('trailrun', 'Trail Run'), label('status', 'Sold out'), label('distance', '5 km'), label('distance', 'Half Marathon')];
  const { opportunities: [o] } = await read([page([event('pukeko-run', '2030-02-09')], [card('pukeko-run', ...labels)])]);
  assert.equal(o!.id, 'running-life:pukeko-run');
  assert.deepEqual([o!.type, o!.tags, o!.name], ['race', ['official-race', 'trail'], 'Pukeko Run']);
  assert.deepEqual([o!.place.name, o!.place.exact], ['Taupō, Waikato', false]);
  assert.deepEqual(o!.time, { kind: 'dated', slots: [{ start: '2030-02-09', end: '2030-02-09' }] });
  assert.deepEqual(o!.details, { Distances: '5 km, semi', Discipline: 'Trail', Inscription: 'Complet' });
  assert.equal(o!.source.url, `${SITE}pukeko-run`);
});

test('the dates of a series are together, in order, even over two pages', async () => {
  const { opportunities, calls } = await read([
    page([event('series/2030-02-16', '2030-02-16')], undefined, 2),
    page([event('series/2030-02-16', '2030-02-16'), event('series/2030-02-09', '2030-02-09')]),
  ]);
  assert.equal(calls, 2);
  assert.deepEqual(opportunities.map(({ id, summary, source: { url } }) => [id, summary, url]), [['running-life:series', null, `${SITE}series/2030-02-09`]]);
  assert.deepEqual(opportunities[0]!.time, {
    kind: 'dated', slots: [{ start: '2030-02-09', end: '2030-02-09' }, { start: '2030-02-16', end: '2030-02-16' }],
  });
});

test('a season is not a race of two months', async () => {
  const { opportunities: [o] } = await read([page([event('season', '2030-02-05', '2030-03-26')])]);
  assert.equal(o!.confirmed, false);
  assert.deepEqual(o!.time, { kind: 'dated', slots: [{ start: '2030-02-05', end: '2030-02-05' }, { start: '2030-03-26', end: '2030-03-26' }] });
});

test('the page of a season adds nothing to the dates of its series', async () => {
  const events = [event('series', '2030-02-09', '2030-04-27'), event('series/2030-02-09', '2030-02-09'), event('series/2030-04-27', '2030-04-27')];
  const cards = [card('series'), card('series/2030-02-09', label('status', 'Sold out'), label('distance', '5 km')), card('series/2030-04-27', label('distance', '10 km'))];
  const { opportunities: [o] } = await read([page(events, cards)]);
  assert.deepEqual([o!.confirmed, o!.details], [true, { Distances: '5 km, 10 km' }]);
  assert.deepEqual(o!.time, { kind: 'dated', slots: [{ start: '2030-02-09', end: '2030-02-09' }, { start: '2030-04-27', end: '2030-04-27' }] });
});

test('the page of a season may be the page of its first race', async () => {
  const cancelled = { ...event('series/2030-04-27', '2030-04-27'), eventStatus: 'https://schema.org/EventCancelled' };
  const events = [event('series/2030-02-09', '2030-02-09', '2030-04-27'), event('series/2030-03-09', '2030-03-09'), cancelled];
  const { opportunities: [o] } = await read([page(events)]);
  assert.deepEqual(o!.time, { kind: 'dated', slots: [{ start: '2030-02-09', end: '2030-02-09' }, { start: '2030-03-09', end: '2030-03-09' }] });
});

test('a cancelled race is left out, one without a position is refused', async () => {
  const { opportunities, rejected } = await read([page([
    event('off', '2030-02-09', undefined, { eventStatus: 'https://schema.org/EventCancelled' }),
    event('nowhere', '2030-02-09', undefined, { location: { name: 'Taupō' } }),
  ])]);
  assert.deepEqual([opportunities.length, rejected.map(({ count }) => count)], [0, [1]]);
});

test('a page with dates to be confirmed only is read, a page that has changed is an error', async () => {
  const pages = [page([event('run', '2030-02-09')], undefined, 2), page([], [card('someday', label('status', 'Expected'))])];
  assert.equal((await read(pages)).opportunities.length, 1);
  await assert.rejects(read(['<html>New site</html>']), /pas comprise/);
  await assert.rejects(read([pages[0]!, '<html></html>']), /pas comprise/);
  await assert.rejects(read([pages[0]!, page([], [card('no-data')])]), /pas comprise/);
  const full = Array.from({ length: 20 }, (_, index) => event(`run-${index}`, '2030-02-09'));
  await assert.rejects(read([page(full)]), /pas comprise/, 'the link to the next page has changed');
});

test('« Tester » stops at the first pages', async () => {
  const { read: count, calls } = await read([page([event('one', '2030-02-09'), event('two', '2030-02-09')], undefined, 2)], 1);
  assert.deepEqual([count, calls], [1, 1]);
});
