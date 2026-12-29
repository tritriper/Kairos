import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { PART_BYTES } from '../../shared/streets.ts';
import { fakeCaches } from '../offline/fake-caches.ts';
import { forgetStreets, keepStreets, openStreets, StreetsSource, stopStreets, streetsStore } from './streets.ts';

const EXTRA = 10;
const file = (version = 'v1') => ({ version, size: 2 * PART_BYTES + EXTRA });
/** Each byte says in which part it is. */
const ALL = new Uint8Array(file().size).fill(1).fill(2, PART_BYTES).fill(3, 2 * PART_BYTES);

let caches: ReturnType<typeof fakeCaches>;
let asked: string[];
let lastCache: RequestInit['cache'];
/** Called before each answer. */
let onAsk: (count: number) => void;

beforeEach(async () => {
  caches = fakeCaches();
  asked = [];
  onAsk = () => undefined;
  Object.assign(globalThis, {
    caches,
    fetch: async (url: string, init: RequestInit) => {
      asked.push(url);
      lastCache = init.cache;
      onAsk(asked.length);
      const params = new URL(url, 'https://kairos.test').searchParams;
      const [from, length] = [Number(params.get('from')), Number(params.get('length'))];
      return new Response(ALL.slice(from, from + length));
    },
  });
  await forgetStreets();
  streetsStore.set({ ...streetsStore.get(), isReachable: true });
});

const noNetwork = () => {
  throw new TypeError('fetch failed');
};
const read = async (source: StreetsSource, from: number, length: number) => [...new Uint8Array((await source.getBytes(from, length)).data)];

test('kept streets are read without network, across two parts and at the end', async () => {
  await keepStreets(file());
  assert.deepEqual(streetsStore.get().saved, file());
  assert.equal(streetsStore.get().progress, null);
  onAsk = noNetwork;
  const source = new StreetsSource(file(), true);
  assert.deepEqual(await read(source, PART_BYTES - 2, 4), [1, 1, 2, 2]);
  assert.deepEqual(await read(source, 2 * PART_BYTES + EXTRA - 1, 100), [3]);
});

test('they are found again when the page opens', async () => {
  await keepStreets(file());
  streetsStore.set({ ...streetsStore.get(), saved: null });
  await openStreets();
  assert.deepEqual(streetsStore.get().saved, file());
});

test('after a cut, only what is missing is asked again', async () => {
  onAsk = (count) => {
    if (count === 2) noNetwork();
  };
  await keepStreets(file());
  assert.equal(streetsStore.get().saved, null);
  assert.match(streetsStore.get().error!, /réseau/);
  asked = [];
  onAsk = () => undefined;
  await keepStreets(file());
  assert.equal(asked.length, 2);
  assert.equal(streetsStore.get().error, null);
  assert.deepEqual(streetsStore.get().saved, file());
});

test('stopped by hand, it is not an error', async () => {
  onAsk = (count) => {
    if (count === 2) void stopStreets();
  };
  await keepStreets(file());
  assert.deepEqual(streetsStore.get(), { saved: null, hasParts: true, progress: null, error: null, isReachable: true });
});

test('a phone without room says so', async () => {
  const working = caches.open;
  caches.open = async (name) => ({ ...(await working(name)), put: () => Promise.reject(new Error('QuotaExceededError')) });
  await keepStreets(file());
  assert.match(streetsStore.get().error!, /place/);
});

test('newer streets take the place of the old ones, which serve until then', async () => {
  await keepStreets(file('v1'));
  onAsk = (count) => {
    if (count > 4) noNetwork();
  };
  await keepStreets(file('v2'));
  assert.equal(streetsStore.get().saved!.version, 'v1');
  onAsk = () => undefined;
  await keepStreets(file('v2'));
  assert.equal(streetsStore.get().saved!.version, 'v2');
  assert.ok(caches.paths('streets').every((path) => !path.includes('v1')));
});

test('what an older try left goes away as soon as another version is asked', async () => {
  onAsk = (count) => {
    if (count === 2) noNetwork();
  };
  await keepStreets(file('v1'));
  assert.ok(streetsStore.get().hasParts);
  asked = [];
  await keepStreets(file('v2'));
  assert.deepEqual(caches.paths('streets'), ['/streets/v2/0']);
  await forgetStreets();
  assert.equal(streetsStore.get().hasParts, false);
});

test('leaving erases them', async () => {
  await keepStreets(file());
  await forgetStreets();
  assert.equal(streetsStore.get().saved, null);
  assert.deepEqual(await caches.keys(), []);
});

test('streets not kept come from the server, a few bytes at a time', async () => {
  const source = new StreetsSource(file(), false);
  assert.deepEqual(await read(source, PART_BYTES, 2), [2, 2]);
  assert.deepEqual(asked, [`/api/map/streets/parts/v1?from=${PART_BYTES}&length=2`]);
});

test('a part that the browser cleaned comes from the server', async () => {
  await keepStreets(file());
  await (await caches.open('streets')).delete('/streets/v1/1');
  asked = [];
  assert.deepEqual(await read(new StreetsSource(file(), true), PART_BYTES, 1), [2]);
  assert.equal(asked.length, 1);
});

const nextChange = () => new Promise<void>((resolve) => {
  const stop = streetsStore.subscribe(() => {
    stop();
    resolve();
  });
});

test('without network, the streets are said missing until the server answers', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  onAsk = noNetwork;
  const source = new StreetsSource(file(), false);
  await assert.rejects(source.getBytes(0, 1));
  assert.equal(streetsStore.get().isReachable, false);
  onAsk = () => undefined;
  // The browser may still have some bytes: they prove nothing.
  await source.getBytes(0, 1);
  assert.equal(streetsStore.get().isReachable, false);
  t.mock.timers.tick(15_000);
  await nextChange();
  assert.ok(streetsStore.get().isReachable);
  assert.equal(lastCache, 'no-store');
});

test('a server that replaced the streets is not a server that is gone', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  Object.assign(globalThis, { fetch: async () => Response.json({ error: 'Remplacées.' }, { status: 404 }) });
  await assert.rejects(new StreetsSource(file(), false).getBytes(0, 1));
  assert.equal(streetsStore.get().isReachable, false);
  t.mock.timers.tick(15_000);
  await nextChange();
  assert.ok(streetsStore.get().isReachable);
});
