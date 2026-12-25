import assert from 'node:assert/strict';
import { afterEach, mock, test } from 'node:test';
import { exampleDraft, exampleSource } from '../sources/example.ts';
import type { ReadContext } from '../sources/source.ts';
import { countFields, readSource } from './reader.ts';

const options = { secrets: {}, signal: new AbortController().signal };
const fetching = (call: (fetch: ReadContext['fetch']) => Promise<unknown>) =>
  exampleSource({
    async *read({ fetch }) {
      await call(fetch);
      yield exampleDraft('1');
    },
  });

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
