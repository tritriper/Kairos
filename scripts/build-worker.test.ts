import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { fakeCaches } from '../page/offline/fake-caches.ts';
import { buildWorker } from './build-worker.ts';

let dist: string;
before(async () => {
  dist = await mkdtemp(path.join(tmpdir(), 'kairos-page-'));
  await mkdir(path.join(dist, 'assets'));
  await writeFile(path.join(dist, 'index.html'), 'page');
  await writeFile(path.join(dist, 'assets/index-abc.js'), 'code');
});
after(() => rm(dist, { recursive: true }));

const fetch = () => Promise.reject(new TypeError('fetch failed'));

/** Runs the built worker as a browser would. The network is down once it is installed. */
async function start(caches: ReturnType<typeof fakeCaches>) {
  await buildWorker(dist);
  const listeners: Record<string, (event: object) => void> = {};
  const self = {
    location: { origin: 'https://kairos.test' },
    clients: { claim: async () => undefined },
    skipWaiting: () => undefined,
    addEventListener: (type: string, listener: (event: object) => void) => (listeners[type] = listener),
  };
  runInNewContext(await readFile(path.join(dist, 'sw.js'), 'utf8'), { self, caches, fetch, URL });
  for (const type of ['install', 'activate']) {
    let work: Promise<unknown> | undefined;
    listeners[type]!({ waitUntil: (promise: Promise<unknown>) => (work = promise) });
    await work;
  }
  /** The body served, or null when the request is left to the browser. */
  return async (address: string, request: object = {}) => {
    let answer: Promise<Response> | null = null;
    const url = new URL(address, self.location.origin).href;
    listeners.fetch!({ request: { method: 'GET', mode: 'cors', url, ...request }, respondWith: (promise: Promise<Response>) => (answer = promise) });
    return answer && (await (answer as Promise<Response>)).text();
  };
}

test('without network, every address opens the page and its files', async () => {
  const get = await start(fakeCaches());
  assert.equal(await get('/fiche/abc?quand=demain', { mode: 'navigate' }), '/');
  assert.equal(await get('/assets/index-abc.js'), '/assets/index-abc.js');
});

test('the API, the changes and the other sites are left to the network', async () => {
  const get = await start(fakeCaches());
  assert.equal(await get('/api/opportunities'), null);
  assert.equal(await get('/', { method: 'POST' }), null);
  assert.equal(await get('https://elsewhere.test/map.png'), null);
});

test('a new version replaces the files of the previous one, never the data', async () => {
  const caches = fakeCaches();
  await (await caches.open('data')).put('/opportunities', new Response('[]'));
  await start(caches);
  const [, first] = await caches.keys();
  await start(caches);
  assert.deepEqual(await caches.keys(), ['data', first], 'same files, same version');
  await writeFile(path.join(dist, 'index.html'), 'newer page');
  await start(caches);
  const names = await caches.keys();
  assert.equal(names.length, 2);
  assert.ok(!names.includes(first!));
  assert.deepEqual(caches.paths('data'), ['/opportunities']);
});
