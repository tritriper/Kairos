import assert from 'node:assert/strict';
import { beforeEach, mock, test } from 'node:test';
import { ApiError } from '../api.ts';
import { fakeCaches } from './fake-caches.ts';
import { Kept } from './kept.ts';

type Answer = (init: RequestInit) => Response;

let caches: ReturnType<typeof fakeCaches>;
beforeEach(() => {
  caches = fakeCaches();
  Object.assign(globalThis, { caches });
});

const list = (items: string[], etag = '"1"'): Answer => () => new Response(JSON.stringify(items), { headers: { ETag: etag } });
const refused: Answer = () => new Response('{"error":"Code personnel demandé."}', { status: 401 });
const unreachable: Answer = () => {
  throw new TypeError('fetch failed');
};
const cut: Answer = () =>
  new Response(new ReadableStream({
    start(controller) {
      controller.enqueue(new TextEncoder().encode('["beach",'));
      controller.error(new Error('connection lost'));
    },
  }));

/** Makes the server answer that way, and counts the calls. */
function server(answer: Answer) {
  const fetch = mock.fn(async (_path: string, init: RequestInit) => answer(init));
  Object.assign(globalThis, { fetch });
  return fetch;
}

/** The page closed, then opened again on the same phone. */
const open = () => new Kept<string>('/things');

/** A phone that already has the beach. */
async function openedOnce() {
  server(list(['beach']));
  await open().load();
}

test('the list opens without network, with its date, once it was loaded', async () => {
  await openedOnce();
  server(unreachable);
  const kept = open();
  await kept.load();
  await kept.check();
  const { items, isSaved, checkedAt, failure } = kept.get();
  assert.deepEqual(items, ['beach']);
  assert.ok(isSaved);
  assert.ok(Date.now() - Date.parse(checkedAt!) < 10_000);
  assert.equal(failure?.status, 0);
});

test('the copy shows at once, before the server answers', async () => {
  await openedOnce();
  Object.assign(globalThis, { fetch: () => new Promise(() => undefined) });
  const kept = open();
  await kept.load();
  assert.deepEqual(kept.get().items, ['beach']);
  assert.ok(kept.get().isChecking);
});

test('only something newer is downloaded, and then replaces the copy', async () => {
  await openedOnce();
  const same = server((init) => {
    assert.deepEqual(init.headers, { 'If-None-Match': '"1"' });
    return new Response(null, { status: 304 });
  });
  let kept = open();
  await kept.load();
  await kept.check();
  assert.equal(same.mock.callCount(), 1);
  assert.deepEqual(kept.get().items, ['beach']);

  server(list(['beach', 'market'], '"2"'));
  await kept.check();
  assert.deepEqual(kept.get().items, ['beach', 'market']);
  server(unreachable);
  kept = open();
  await kept.load();
  assert.deepEqual(kept.get().items, ['beach', 'market']);
});

const useless: Record<string, Answer> = {
  'cut in the middle': cut,
  'the page of a hotel network': () => new Response('<html>Welcome</html>'),
  'a server that lost its data': list([], '"0"'),
  'a server in trouble': () => new Response('Bad gateway', { status: 502 }),
};
for (const [name, answer] of Object.entries(useless)) {
  test(`the copy survives an unusable answer: ${name}`, async () => {
    await openedOnce();
    server(answer);
    const kept = open();
    await kept.load();
    await kept.check();
    assert.ok(kept.get().failure);
    server(unreachable);
    const again = open();
    await again.load();
    assert.deepEqual(again.get().items, ['beach']);
  });
}

test('a refused code erases the copy', async () => {
  await openedOnce();
  server(refused);
  const kept = open();
  await kept.load();
  await kept.check();
  assert.equal(kept.get().items, null);
  assert.equal(kept.get().failure?.status, 401);
  assert.deepEqual(caches.paths('data'), []);
});

test('leaving erases the copy, even when a check was still running', async () => {
  await openedOnce();
  let answerNow!: () => void;
  Object.assign(globalThis, {
    fetch: () => new Promise<Response>((resolve) => {
      answerNow = () => resolve(new Response('["market"]'));
    }),
  });
  const kept = open();
  await kept.load();
  const leaving = kept.forget();
  answerNow();
  await leaving;
  assert.equal(kept.get().items, null);
  assert.deepEqual(caches.paths('data'), []);
});

test('with nothing on the phone nor from the server, the reason is thrown', async () => {
  server(unreachable);
  const kept = open();
  await assert.rejects(kept.load(), (error) => error instanceof ApiError && error.status === 0);
  server(list(['beach']));
  await kept.load();
  assert.deepEqual(kept.get().items, ['beach']);
});

test('a phone without room still shows the list, says so, and tries again', async () => {
  const working = caches.open;
  caches.open = async (name) => ({ ...(await working(name)), put: () => Promise.reject(new Error('QuotaExceededError')) });
  server(list(['beach']));
  const kept = open();
  await kept.load();
  assert.deepEqual(kept.get().items, ['beach']);
  assert.equal(kept.get().isSaved, false);
  caches.open = working;
  await kept.check();
  assert.ok(kept.get().isSaved);
});
