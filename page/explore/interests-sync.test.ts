import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { changeAfter, merge } from '../../shared/personal.ts';
import { ApiError } from '../api.ts';
import { createStore } from '../store.ts';
import { DEFAULT_INTERESTS, setLevel } from './interests.ts';
import { readSavedInterests, type SavedInterests } from './interests-saved.ts';
import { syncInterests } from './interests-sync.ts';

let kept: SavedInterests;
let isReachable: boolean;
beforeEach(() => {
  kept = {};
  isReachable = true;
});

/** A phone, and its link to the same server as the others. */
function phone(saved: unknown = null) {
  const store = createStore(readSavedInterests(saved));
  const server = createStore<SavedInterests>({});
  const sync = syncInterests(store, server, async (mine) => {
    if (!isReachable) throw new ApiError(0, 'Serveur injoignable.');
    kept = merge(kept, mine);
    return structuredClone(kept);
  });
  const setWalk = (level: number) => {
    const { axes, off } = setLevel(store.get().radar ?? DEFAULT_INTERESTS, 'walk', level);
    store.set({ radar: { axes, off, changedAt: changeAfter(store.get().radar) } });
  };
  return { store, sync, setWalk };
}

const walk = ({ radar }: SavedInterests) => radar?.axes.find(({ key }) => key === 'walk')?.level;
/** The radar as phones kept it before it had a date. */
const undated = setLevel(DEFAULT_INTERESTS, 'walk', 5);

/** The two ways to have a radar on the server. */
const firsts = {
  'set once with a new code': async () => {
    const old = phone();
    await old.sync.now();
    old.setWalk(5);
    await old.sync.now();
  },
  'kept before radars had a date': () => phone(undated).sync.now(),
};

for (const [name, first] of Object.entries(firsts)) {
  for (const changes of [[1], [1, 2]]) {
    test(`a radar ${name} survives ${changes.length} change(s) made on a new phone before the first exchange`, async () => {
      await first();
      assert.equal(walk(kept), 5);
      const fresh = phone();
      isReachable = false;
      await fresh.sync.now();
      changes.forEach(fresh.setWalk);
      isReachable = true;
      await fresh.sync.now();
      assert.deepEqual([walk(kept), walk(fresh.store.get()), fresh.sync.state.get()], [5, 5, 'copied']);
      fresh.setWalk(4);
      await fresh.sync.now();
      assert.equal(walk(kept), 4);
    });
  }
}

test('two phones with different radars from before end up with the same', async () => {
  const [one, two] = [phone(undated), phone(setLevel(DEFAULT_INTERESTS, 'walk', 1))];
  await one.sync.now();
  await two.sync.now();
  assert.deepEqual(two.store.get(), one.store.get());
});

test('a radar set without network goes to a server that has none, then the latest change wins', async () => {
  const [one, two] = [phone(), phone()];
  isReachable = false;
  one.setWalk(5);
  await one.sync.now();
  assert.equal(one.sync.state.get(), 'waiting');
  isReachable = true;
  await one.sync.now();
  await two.sync.now();
  two.setWalk(1);
  await two.sync.now();
  await one.sync.now();
  assert.deepEqual([walk(kept), walk(one.store.get())], [1, 1]);
});

test('a phone whose old page dropped the families takes them back once updated', async () => {
  const whole = { ...setLevel(setLevel(DEFAULT_INTERESTS, 'music', 4), 'electronic', 5), changedAt: '2030-01-01T00:00:00.000Z' };
  kept = { radar: whole };
  const known = ['race', 'walk', 'nature', 'sleep', 'electronic'];
  const updated = phone({ radar: { ...whole, axes: whole.axes.filter(({ key }) => known.includes(key)) } });
  await updated.sync.now();
  assert.deepEqual([updated.store.get(), kept], [{ radar: whole }, { radar: whole }]);
});

test('a change to an older radar goes to the server, even when its date is ahead', async () => {
  const old = { axes: [{ key: 'walk', level: 5 }, { key: 'concert', level: 3 }, { key: 'museum', level: 3 }], off: [], changedAt: '2099-01-01T00:00:00.000Z' };
  kept = { radar: old } as unknown as SavedInterests;
  const updated = phone();
  await updated.sync.now();
  updated.setWalk(2);
  await updated.sync.now();
  assert.deepEqual([walk(kept), updated.sync.state.get()], [2, 'copied']);
});
