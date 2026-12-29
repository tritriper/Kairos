import assert from 'node:assert/strict';
import { afterEach, mock, test } from 'node:test';
import { setTimeout } from 'node:timers/promises';
import { exampleDraft, exampleSource, exampleUnlock } from '../sources/example.ts';
import type { ReadContext } from '../sources/source.ts';
import { PlaceFinder } from './place-finder.ts';
import { countFields, readSource } from './reader.ts';
import { noRedaction, redactor } from './vault.ts';

const options = { secrets: {}, redact: noRedaction, signal: new AbortController().signal };
const fetching = (call: (fetch: ReadContext['fetch']) => Promise<unknown>) =>
  exampleSource({
    async *read({ fetch }) {
      await call(fetch);
      yield exampleDraft('1');
    },
  });

const taupo = { name: 'Taupō', kind: 'Town', isFormer: false, districts: ['Taupo District'], lat: -38.7, lon: 176.1 };

afterEach(() => mock.restoreAll());

test('each opportunity carries its site, its page and its dates', async () => {
  const { opportunities } = await readSource(exampleSource(), options);
  const { id, source, place } = opportunities[0]!;
  assert.equal(id, 'example:1');
  assert.equal(place.island, 'north');
  assert.equal(source.site, 'Site inventé');
  assert.equal(source.url, 'https://example.org/1');
  assert.equal(Date.parse(source.expiresAt) - Date.parse(source.readAt), 10 * 86_400_000);
});

test('a dated opportunity expires after its last day', async () => {
  const time = { kind: 'dated' as const, slots: [{ start: '2030-02-10', end: '2030-02-12' }] };
  const source = exampleSource({ map: () => exampleDraft('1', { time }) });
  const { opportunities } = await readSource(source, options);
  assert.equal(opportunities[0]!.source.expiresAt.slice(0, 10), '2030-02-13');
});

test('bad items are counted with their reason, and do not stop the good ones', async () => {
  const source = exampleSource({
    async *read() {
      yield exampleDraft('1');
      yield exampleDraft('1');
      yield exampleDraft('2', { name: '' });
      yield exampleDraft('3', { name: '' });
    },
  });
  const { read, opportunities, rejected } = await readSource(source, options);
  assert.equal(read, 4);
  assert.equal(opportunities.length, 1);
  assert.deepEqual(rejected.map((r) => r.count), [1, 2]);
  assert.match(rejected[1]!.reason, /^name/);
});

test('a limit stops the read early', async () => {
  const { read } = await readSource(exampleSource(), { ...options, limit: 1 });
  assert.equal(read, 1);
});

test('an HTTP error stops the read and says what the site answered', async () => {
  mock.method(globalThis, 'fetch', async () => new Response('bad key', { status: 401 }));
  await assert.rejects(
    readSource(fetching((fetch) => fetch('https://example.org/api')), options),
    /HTTP 401 sur example\.org : bad key/,
  );
});

test('a busy site gets a second chance', async () => {
  const answers = [new Response('', { status: 503 }), new Response('fine')];
  const calls = mock.method(globalThis, 'fetch', async () => answers.shift()!);
  await readSource(fetching((fetch) => fetch('https://example.org/api')), options);
  assert.equal(calls.mock.callCount(), 2);
});

test('fields are counted only when they are known', async () => {
  const { opportunities } = await readSource(exampleSource(), options);
  const filled = Object.fromEntries(countFields(opportunities).map((f) => [f.name, f.filled]));
  assert.equal(filled.position, 2);
  assert.equal(filled.price, 0);
});

test('an item that names a town gets its position, said to be inexact', async () => {
  const places = { finder: async () => new PlaceFinder([taupo]) };
  const source = exampleSource({
    async *read() {
      yield exampleDraft('1', { place: { name: 'Salle inventée', near: 'Salle inventée, Taupo' } });
      yield exampleDraft('2', { place: { name: 'Ailleurs', near: 'Ville inventée' } });
      yield exampleDraft('3', { place: { name: 'Sans ville', near: ' ' } });
    },
  });
  const { opportunities, rejected } = await readSource(source, { ...options, places });
  assert.deepEqual(opportunities.map((o) => o.place), [
    { name: 'Salle inventée', lat: -38.7, lon: 176.1, exact: false, island: 'north' },
  ]);
  assert.deepEqual(rejected.map((r) => r.count), [1, 1]);
  assert.match(rejected[0]!.reason, /ville introuvable : « Ville inventée »/);
  assert.match(rejected[1]!.reason, /^place\.near : /);
});

test('an item without a town gets the name of the closest one', async () => {
  const places = { finder: async () => new PlaceFinder([taupo]) };
  const source = exampleSource({
    async *read() {
      yield exampleDraft('1', { place: { lat: -38.75, lon: 176.1 } });
      yield exampleDraft('2', { place: { lat: -40.9, lon: 174.9 } });
    },
  });
  const { opportunities, rejected } = await readSource(source, { ...options, places });
  assert.deepEqual(opportunities.map((o) => o.place), [{ name: 'Taupō', lat: -38.75, lon: 176.1, exact: true, island: 'north' }]);
  assert.deepEqual(rejected.map((r) => r.reason), ['aucun lieu connu à cet endroit']);
});

test('a doubtful position is kept near its town only', async () => {
  const places = { finder: async () => new PlaceFinder([taupo]) };
  const near = { name: 'Salle inventée', near: 'Taupo' };
  const source = exampleSource({
    async *read() {
      yield exampleDraft('1', { place: { ...near, lat: -38.75, lon: 176.1 } });
      yield exampleDraft('2', { place: { ...near, lat: -40.9, lon: 174.9 } });
    },
  });
  const { opportunities } = await readSource(source, { ...options, places });
  assert.deepEqual(opportunities.map(({ place }) => [place.lat, place.exact]), [[-38.75, true], [-38.7, false]]);
});

test('the place names do not wait for the pause of the source', async () => {
  mock.method(globalThis, 'fetch', async () => new Response('fine'));
  const source = exampleSource({
    pauseMs: 60_000,
    async *read({ fetch }) {
      await fetch('https://example.org/events');
      yield exampleDraft('1', { place: { name: 'Taupō', near: 'Taupō' } });
    },
  });
  const places = {
    finder: async (fetch: ReadContext['fetch']) => {
      await fetch('https://example.org/places');
      return new PlaceFinder([]);
    },
  };
  const { read } = await readSource(source, { ...options, places, signal: AbortSignal.timeout(2000) });
  assert.equal(read, 1);
});

test('without the place names the whole read fails, instead of losing part of it', async () => {
  const places = {
    finder: async () => {
      throw new Error('Liste des lieux indisponible');
    },
  };
  const source = exampleSource({
    async *read() {
      yield exampleDraft('1');
      yield exampleDraft('2', { place: { name: 'Taupō', near: 'Taupō' } });
    },
  });
  await assert.rejects(readSource(source, { ...options, places }), /indisponible/);
});

test('calls made together still leave one by one, with the pause', async () => {
  let running = 0;
  const starts: number[] = [];
  mock.method(globalThis, 'fetch', async () => {
    assert.equal((running += 1), 1);
    starts.push(performance.now());
    await setTimeout(5);
    running -= 1;
    return new Response('fine');
  });
  const together = fetching((fetch) => Promise.all([1, 2, 3].map((n) => fetch(`https://example.org/${n}`))));
  await readSource({ ...together, pauseMs: 30 }, options);
  assert.ok(starts[2]! - starts[0]! >= 55);
});

test('a source that never answers is left behind when the signal fires', async () => {
  const stuck = fetching(() => new Promise(() => undefined));
  const signal = AbortSignal.timeout(20);
  await assert.rejects(readSource(stuck, { ...options, signal }), { name: 'TimeoutError' });
});

test('a token cut or escaped in an excerpt is still masked', async () => {
  const token = 'inv"ented-token-abcdefghijklmnop';
  const redact = redactor(exampleSource({ unlock: exampleUnlock }), { user: 'kiwi', token });
  const secret = { ...options, redact };
  mock.method(globalThis, 'fetch', async () => new Response(`${'x'.repeat(285)} ${token}`, { status: 401 }));
  await assert.rejects(
    readSource(fetching((fetch) => fetch('https://example.org/api')), secret),
    (error: Error) => !error.message.includes('inv"'),
  );
  const refused = exampleSource({ map: () => exampleDraft('1', { name: '' }) });
  refused.read = async function* () {
    for (let padding = 230; padding < 300; padding += 1) yield { text: `${'x'.repeat(padding)}${token}` };
    yield { text: token };
  };
  const { rejected } = await readSource(refused, secret);
  assert.ok(!/inv\\?"/.test(JSON.stringify(rejected)));
});

test('refusal reasons are French, and grouped past a limit', async () => {
  const source = exampleSource({
    async *read() {
      yield exampleDraft('1', { name: '' });
      for (let i = 0; i < 50; i += 1) yield exampleDraft(`bad-${i}`);
    },
    map: (draft) => {
      if (draft.key.startsWith('bad')) throw new Error(draft.key);
      return draft;
    },
  });
  const { rejected } = await readSource(source, options);
  assert.match(rejected[0]!.reason, /Trop petit/);
  assert.equal(rejected.length, 21);
  assert.equal(rejected.reduce((sum, r) => sum + r.count, 0), 51);
});
