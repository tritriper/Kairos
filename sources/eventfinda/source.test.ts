import assert from 'node:assert/strict';
import { afterEach, beforeEach, mock, test } from 'node:test';
import { PlaceFinder } from '../../server/place-finder.ts';
import { readSource } from '../../server/reader.ts';
import { noRedaction } from '../../server/vault.ts';
import type { Opportunity } from '../../shared/opportunity.ts';
import source from './source.ts';

/** Saturday 4 May 2030 in New Zealand. */
const NOW = new Date('2030-05-03T20:00:00Z');
const SECRETS = { user: 'invented-user', password: 'invented-pāssword' };

const list = (name: string, items: unknown[], count = items.length) => ({ '@attributes': { count }, [name]: items });
const session = (id: number, start: string, end: string | null = null, changes = {}) =>
  ({ id, datetime_start: start, datetime_end: end, is_cancelled: false, ...changes });
const evening = (id: number, day: string) => session(id, `${day} 19:30:00`, `${day} 22:00:00`);

/** An invented event, in the format of the documentation. */
const event = (changes: Record<string, unknown> = {}) => ({
  id: 7,
  url: 'https://www.eventfinda.co.nz/2030/invented-night/oamaru',
  name: 'Invented Night ',
  description: 'Songs &amp; stories...',
  datetime_start: '2030-06-01 19:30:00',
  datetime_end: '2030-06-01 22:00:00',
  is_free: false,
  is_cancelled: false,
  restrictions: 'R18',
  address: '1 Invented Street, Oamaru, Waitaki',
  location_summary: 'Invented Hall, Oamaru',
  point: { lat: -45.1, lng: 170.97 },
  category: { id: 1, name: 'Jazz' },
  sessions: list('sessions', [evening(1, '2030-06-01')]),
  ticket_types: list('ticket_types', [{ price: '25.00' }, { price: '40.00' }]),
  web_sites: list('web_sites', [
    { url: 'https://www.eventfinda.co.nz/tickets' }, { url: 'https://example.org/night' },
  ]),
  ...changes,
});

const places = {
  finder: async () =>
    new PlaceFinder([
      { name: 'Oamaru', kind: 'Town', isFormer: false, districts: ['Waitaki District'], lat: -45.09, lon: 170.98 },
    ]),
};
const { signal } = new AbortController();
const read = (limit?: number, secrets: Record<string, string> = SECRETS) =>
  readSource({ ...source, pauseMs: 0 }, { secrets, redact: noRedaction, places, signal, ...(limit && { limit }) });

/** The API reads a day in UTC: it starts at noon in New Zealand. */
const inUtc = (local: string) => new Date(Date.parse(`${local.replace(' ', 'T')}Z`) - 43_200_000).toISOString();

/** Answers as the API does: a page of the events, or one event alone with 20 sessions from a day. */
function site(events: ReturnType<typeof event>[], total = events.length) {
  const queries: URLSearchParams[] = [];
  const cut = (one: ReturnType<typeof event>, from: string) => {
    const matching = one.sessions.sessions as ReturnType<typeof session>[];
    const left = matching.filter(({ datetime_start: start }) => inUtc(start) >= from);
    return { ...one, sessions: list('sessions', left.slice(0, 20), left.length) };
  };
  const call = mock.method(globalThis, 'fetch', async (input: string | URL, _init?: RequestInit) => {
    const query = new URL(String(input)).searchParams;
    queries.push(query);
    const from = query.get('start_date')!;
    const id = query.get('id');
    if (id) return Response.json(list('events', events.filter((one) => String(one.id) === id).map((one) => cut(one, from))));
    const offset = Number(query.get('offset'));
    const page = events.slice(offset, offset + Number(query.get('rows')));
    return Response.json(list('events', page.map((one) => cut(one, from)), total));
  });
  return { queries, call };
}

/** Gives the same answer to every call. */
function answer(make: () => Response) {
  mock.restoreAll();
  mock.method(globalThis, 'fetch', async () => make());
}

async function readOne(changes?: Record<string, unknown>) {
  site([event(changes)]);
  const { opportunities, rejected } = await read();
  mock.restoreAll();
  assert.deepEqual(rejected, []);
  return opportunities[0]!;
}

const slotsOf = async (...sessions: unknown[]) => {
  const o = await readOne({ sessions: list('sessions', sessions) });
  return o.time.kind === 'dated' ? o.time.slots : [];
};

const dayAfter = (day: string, days: number) => new Date(Date.parse(day) + days * 86_400_000).toISOString().slice(0, 10);
const daily = (count: number, step = 1) =>
  Array.from({ length: count }, (_, i) => evening(i + 1, dayAfter('2030-05-04', i * step)));

beforeEach(() => mock.timers.enable({ apis: ['Date'], now: NOW }));
afterEach(() => {
  mock.timers.reset();
  mock.restoreAll();
});

test('an event becomes an opportunity, at the position of its venue', async () => {
  const o = await readOne();
  assert.equal(o.id, 'eventfinda:7');
  assert.equal(o.type, 'event');
  assert.equal(o.name, 'Invented Night');
  assert.equal(o.summary, 'Songs & stories...');
  assert.deepEqual(o.tags, ['concert']);
  assert.deepEqual(o.place, { name: 'Invented Hall, Oamaru', lat: -45.1, lon: 170.97, exact: true, island: 'south' });
  assert.deepEqual(o.time, { kind: 'dated', slots: [{ start: '2030-06-01T19:30', end: '2030-06-01T22:00' }] });
  assert.deepEqual(o.price, { kind: 'paid', min: 25, max: 40 });
  assert.deepEqual(o.details, { Genre: 'Jazz', Adresse: '1 Invented Street, Oamaru, Waitaki', Public: 'R18' });
  assert.equal(o.officialUrl, 'https://example.org/night');
  assert.equal(o.source.url, 'https://www.eventfinda.co.nz/2030/invented-night/oamaru');
});

test('missing fields stay unknown, and the town gives the position', async () => {
  const bare = { id: 8, url: 'https://www.eventfinda.co.nz/2030/x', name: 'Bare', datetime_start: '2030-06-01 10:00:00' };
  answer(() => Response.json(list('events', [{ ...bare, location_summary: 'Oamaru' }])));
  const { opportunities: [o], rejected } = await read();
  assert.deepEqual(rejected, []);
  assert.deepEqual(o!.time, { kind: 'dated', slots: [{ start: '2030-06-01T10:00', end: null }] });
  assert.deepEqual([o!.place.name, o!.place.lat, o!.place.exact], ['Oamaru', -45.09, false]);
  assert.deepEqual([o!.price, o!.summary, o!.officialUrl, o!.tags], [{ kind: 'unknown' }, null, null, []]);
  assert.deepEqual(o!.details, {});
});

test('sessions: past, called off and double ones are left out, long ones keep their days', async () => {
  assert.deepEqual(
    await slotsOf(
      evening(1, '2030-05-03'), evening(2, '2030-05-04'), evening(3, '2030-05-04'),
      session(4, '2030-05-05 19:30:00', null, { is_cancelled: '1' }),
      session(5, '2030-05-06 21:00:00', '2030-05-07 02:00:00'),
      session(6, '2030-05-08 10:00:00', '2030-06-08 17:00:00'),
      session(7, '2030-06-09 00:00:00', '2030-06-09 23:59:00'),
      session(8, '2030-06-15 09:00:00', '2030-06-16 17:00:00'),
      session(9, '2030-06-20 19:00:00', '2030-06-20 00:00:00'),
      session(10, '2030-06-21 18:00:00', '2030-06-23 00:00:00'),
    ),
    [
      { start: '2030-05-04T19:30', end: '2030-05-04T22:00' },
      { start: '2030-05-06T21:00', end: '2030-05-07T02:00' },
      { start: '2030-05-08', end: '2030-06-08' },
      { start: '2030-06-09', end: '2030-06-09' },
      { start: '2030-06-15', end: '2030-06-16' },
      { start: '2030-06-20T19:00', end: null },
      { start: '2030-06-21', end: '2030-06-22' },
    ],
  );
});

test('free, sold and unknown prices', async () => {
  assert.deepEqual((await readOne({ is_free: true, ticket_types: undefined })).price, { kind: 'free' });
  assert.equal((await readOne({ is_free: true })).price.kind, 'paid');
  assert.deepEqual((await readOne({ ticket_types: list('ticket_types', [{ price: '0.00' }]) })).price, { kind: 'unknown' });
});

test('the category gives the tag, the name says a market or a festival', async () => {
  const tagsOf = async (name: string) => (await readOne({ category: { name } })).tags;
  assert.deepEqual(await tagsOf('Dance Classes'), ['workshop']);
  assert.deepEqual(await tagsOf('Drum & Bass'), ['concert', 'electronic']);
  for (const name of ['Comedy', 'Musicals', 'Dance']) assert.deepEqual(await tagsOf(name), ['theatre'], name);
  for (const name of ['Classical Music', 'Classic Rock', 'Indie', 'Funk', 'Variety Concerts', 'World']) {
    assert.deepEqual(await tagsOf(name), ['concert'], name);
  }
  for (const name of ['Rock Climbing', 'Cross Country', 'Open House', 'Pop-up']) assert.deepEqual(await tagsOf(name), [], name);
  assert.deepEqual(await tagsOf('Something New'), []);
  assert.equal((await readOne({ name: 'Invented Night Market' })).type, 'market');
  assert.deepEqual((await readOne({ name: 'Invented Fest' })).tags, ['concert', 'festival']);
});

test('what is over, called off, online or for business is left out', async () => {
  site([
    event({ id: 1, sessions: list('sessions', [evening(1, '2030-05-03')]) }),
    event({ id: 2, is_cancelled: true }),
    event({ id: 3, name: 'POSTPONED: Invented Night' }),
    event({ id: 4, location_summary: 'Online' }),
    event({ id: 5, category: { name: 'Business & Professional' } }),
    event({ id: 6 }),
  ]);
  const { read: count, opportunities, rejected } = await read();
  assert.deepEqual([count, opportunities.map((o) => o.id), rejected], [6, ['eventfinda:6'], []]);
});

test('reads every page, with the login, one event once', async () => {
  const events = Array.from({ length: 45 }, (_, i) => event({ id: i === 20 ? 19 : i }));
  const { queries, call } = site(events);
  const { opportunities, rejected } = await read();
  assert.deepEqual([opportunities.length, rejected], [44, []]);
  assert.deepEqual(queries.map((query) => query.get('offset')), ['0', '20', '40']);
  assert.equal(queries[0]!.get('start_date'), '2030-05-03');
  const sent = new Headers(call.mock.calls[0]!.arguments[1]!.headers).get('authorization');
  assert.equal(Buffer.from(sent!.replace('Basic ', ''), 'base64').toString(), 'invented-user:invented-pāssword');
});

const isPartial = (o: Opportunity | undefined) => 'Autres dates' in o!.details;
/** `perDay` sessions a day, one an hour from 9:00 on, starting yesterday. */
const busy = (days: number, perDay: number) =>
  Array.from({ length: days * perDay }, (_, i) =>
    session(i, `${dayAfter('2030-05-03', Math.floor(i / perDay))} ${String((9 + (i % perDay)) % 24).padStart(2, '0')}:00:00`));
const sessionsOf = async (sessions: unknown[]) => {
  const { queries } = site([event({ sessions: list('sessions', sessions) })]);
  const { opportunities: [o], rejected } = await read();
  mock.restoreAll();
  assert.deepEqual(rejected, []);
  return { o, count: o?.time.kind === 'dated' ? o.time.slots.length : 0, calls: queries.length - 1 };
};

test('an event with more than 20 sessions is asked again, up to four months', async () => {
  const everyDay = await sessionsOf(daily(50));
  assert.deepEqual([everyDay.count, everyDay.calls, isPartial(everyDay.o)], [50, 2, false]);
  // Morning sessions belong to the day before, for the API.
  const mornings = await sessionsOf(busy(20, 3));
  assert.deepEqual([mornings.count, isPartial(mornings.o)], [57, false]);

  const weekly = await sessionsOf(daily(60, 7));
  assert.deepEqual([weekly.count, weekly.calls, isPartial(weekly.o)], [20, 0, true]);
});

test('days with more sessions than the API lists: the next days are still read, within a limit', async () => {
  const { o, calls } = await sessionsOf(busy(30, 24));
  const days = o!.time.kind === 'dated' ? new Set(o!.time.slots.map(({ start }) => start.slice(0, 10))) : new Set();
  assert.ok(days.has('2030-05-04') && days.has('2030-05-10'));
  assert.deepEqual([calls, isPartial(o)], [10, true]);
});

test('a full read stops asking for sessions before the time limit', async () => {
  const { queries } = site(Array.from({ length: 200 }, (_, id) => event({ id, sessions: list('sessions', daily(100)) })));
  const inner = globalThis.fetch;
  mock.method(globalThis, 'fetch', (...args: Parameters<typeof fetch>) => {
    mock.timers.setTime(Date.now() + 10_000);
    return inner(...args);
  });
  const { opportunities } = await read();
  assert.equal(opportunities.length, 200);
  // 35 minutes at 10 seconds a call, then the pages that remain.
  assert.ok(queries.length > 200 && queries.length < 225, String(queries.length));
  assert.ok(isPartial(opportunities.at(-1)));
});

/** Reads events that all have more sessions to ask for, when those calls fail. */
function failing(count: number, status: number) {
  mock.restoreAll();
  site(Array.from({ length: count }, (_, id) => event({ id, sessions: list('sessions', daily(50)) })));
  const inner = globalThis.fetch;
  mock.method(globalThis, 'fetch', async (...args: Parameters<typeof fetch>) =>
    new URL(String(args[0])).searchParams.has('id') ? new Response('Error', { status }) : inner(...args));
  return read();
}

test('an event whose sessions fail keeps the first ones; more failures, or a refused login, stop the read', async () => {
  const { opportunities } = await failing(5, 500);
  assert.deepEqual([opportunities.length, isPartial(opportunities[0])], [5, true]);
  await assert.rejects(failing(6, 500), /HTTP 500/);
  await assert.rejects(failing(1, 401), /refuse l’identifiant/);
});

test('a test stays short', async () => {
  const { queries } = site(Array.from({ length: 30 }, (_, id) => event({ id, sessions: list('sessions', daily(50)) })));
  assert.equal((await read(20)).read, 10);
  assert.equal(queries.length, 6);
});

test('a refused login, an incomplete list and another format stop the read', async () => {
  await assert.rejects(read(undefined, { user: 'only' }), /Il manque l’identifiant/);
  answer(() => new Response('Unauthorized', { status: 401 }));
  await assert.rejects(read(), /refuse l’identifiant ou le mot de passe/);
  answer(() => Response.json({ events: [event()] }));
  await assert.rejects(read(), /Réponse sans événements/);
  answer(() => Response.json({ '@attributes': { count: 0 } }));
  assert.equal((await read()).read, 0);
  mock.restoreAll();
  site([event()], 50);
  await assert.rejects(read(), /Liste incomplète : 20 événements sur 50/);
});
