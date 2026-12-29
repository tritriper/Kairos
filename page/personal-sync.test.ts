import assert from 'node:assert/strict';
import { beforeEach, mock, test } from 'node:test';
import type { Notebook } from '../shared/notebook.ts';
import { merge } from '../shared/personal.ts';
import { ApiError } from './api.ts';
import { readNotebook, write } from './explore/notebook.ts';
import { PersonalSync } from './personal-sync.ts';
import { createStore } from './store.ts';

const lake = { id: 'example:lake', name: 'Lake walk' };
const museum = { id: 'example:museum', name: 'Museum' };

let kept: Notebook;
let isReachable: boolean;
beforeEach(() => {
  kept = {};
  isReachable = true;
});

/** A phone, and its link to the same server as the others. */
function phone() {
  const store = createStore<Notebook>({});
  const exchange = mock.fn(async (mine: Notebook) => {
    if (!isReachable) throw new ApiError(0, 'Serveur injoignable.');
    kept = merge(kept, mine);
    return structuredClone(kept);
  });
  const sync = new PersonalSync(store, createStore<Notebook>({}), readNotebook, exchange);
  const change = (o: typeof lake, part: Parameters<typeof write>[2]) => store.set(write(store.get(), o, part, []));
  return { store, sync, exchange, change };
}

test('a favourite comes back on a new phone', async () => {
  const old = phone();
  old.change(lake, { favourite: true, note: 'By bus' });
  await old.sync.now();
  const fresh = phone();
  await fresh.sync.now();
  assert.deepEqual(fresh.store.get(), old.store.get());
  assert.equal(fresh.sync.state.get(), 'copied');
});

test('what is removed on one phone is removed on the other, not brought back', async () => {
  const [one, two] = [phone(), phone()];
  one.change(lake, { favourite: true });
  await one.sync.now();
  await two.sync.now();
  two.change(lake, { favourite: false });
  await two.sync.now();
  await one.sync.now();
  assert.equal(one.store.get()[lake.id]!.favourite, false);
  assert.equal(kept[lake.id]!.favourite, false);
});

test('without network everything stays here, and goes later', async () => {
  isReachable = false;
  const { store, sync, change } = phone();
  change(lake, { favourite: true });
  await sync.now();
  assert.equal(sync.state.get(), 'waiting');
  assert.equal(store.get()[lake.id]!.favourite, true);
  isReachable = true;
  await sync.now();
  assert.equal(sync.state.get(), 'copied');
  isReachable = false;
  await sync.now();
  assert.equal(sync.state.get(), 'copied');
  change(lake, { done: true });
  assert.equal(sync.state.get(), 'waiting');
});

test('what is written while the server answers is neither lost nor said to be copied', async () => {
  const { store, sync, exchange, change } = phone();
  change(lake, { note: 'By' });
  exchange.mock.mockImplementationOnce(async (mine) => {
    change(lake, { note: 'By bus' });
    return { ...mine, [museum.id]: write({}, museum, { done: true }, [])[museum.id]! };
  });
  await sync.now();
  assert.equal(store.get()[lake.id]!.note, 'By bus');
  assert.equal(store.get()[museum.id]!.done, true);
  assert.equal(sync.state.get(), 'waiting');
  await sync.now();
  assert.equal(kept[lake.id]!.note, 'By bus');
  assert.equal(sync.state.get(), 'copied');
});

test('after a failure it tries again by itself, once, then stays quiet', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { sync, exchange, change } = phone();
  isReachable = false;
  change(lake, { favourite: true });
  await Promise.all([sync.now(), sync.now(), sync.now()]);
  assert.equal(exchange.mock.callCount(), 1);
  isReachable = true;
  t.mock.timers.tick(60_000);
  await sync.now();
  assert.equal(sync.state.get(), 'copied');
  const calls = exchange.mock.callCount();
  t.mock.timers.tick(600_000);
  assert.equal(exchange.mock.callCount(), calls);
});

test('an answer that is not a notebook, or a surprise, does not stop the next exchanges', async () => {
  const { sync, exchange, change } = phone();
  change(lake, { favourite: true });
  exchange.mock.mockImplementationOnce(async () => null as never);
  await sync.now();
  assert.equal(sync.state.get(), 'waiting');
  exchange.mock.mockImplementationOnce(async () => {
    throw new TypeError('surprise');
  });
  await assert.rejects(sync.now(), /surprise/);
  await sync.now();
  assert.equal(sync.state.get(), 'copied');
});

test('a note is sent once, when the finger rests', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { sync, exchange, change } = phone();
  for (const note of ['B', 'By', 'By bus']) {
    change(lake, { note });
    t.mock.timers.tick(500);
  }
  assert.equal(exchange.mock.callCount(), 0);
  t.mock.timers.tick(1500);
  t.mock.timers.reset();
  await sync.now();
  assert.equal(exchange.mock.calls[0]!.arguments[0][lake.id]!.note, 'By bus');
});

test('a phone installed again keeps asking until the server has answered once', async (t) => {
  kept = write({}, lake, { favourite: true }, []);
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { store, sync, exchange } = phone();
  isReachable = false;
  await sync.now();
  assert.equal(sync.state.get(), 'copied');
  isReachable = true;
  t.mock.timers.tick(60_000);
  assert.equal(exchange.mock.callCount(), 1);
  t.mock.timers.reset();
  await new Promise(setImmediate);
  assert.equal(exchange.mock.callCount(), 2);
  assert.equal(store.get()[lake.id]!.favourite, true);
});
