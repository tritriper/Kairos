import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { InterestKey } from './families.ts';
import { DEFAULT_INTERESTS, isApart, isOn, levelOf, setLevel, toggle, type Interests } from './interests.ts';
import { readInterests, readSavedInterests } from './interests-saved.ts';

/** The radar of version 0.3 when nobody had touched it, with some changes. */
const TEN = ['festival', 'concert', 'electronic', 'food-drink', 'market', 'official-race', 'social-run', 'walk', 'museum', 'hot-spring'];
const old = (levels: Record<string, number>, off: string[] = [], keys = TEN) =>
  readInterests({ axes: keys.map((key) => ({ key, level: levels[key] ?? 3 })), off });
const levels = (interests: Interests, ...keys: InterestKey[]) => keys.map((key) => (isOn(interests, key) ? levelOf(interests, key) : 0));

test('an old radar left as it was gives families left as they are', () => {
  assert.deepEqual(old({}), DEFAULT_INTERESTS);
});

test('every level of an old radar is kept, and nothing else changes', () => {
  const read = old({ festival: 4, electronic: 5, 'hot-spring': 5, 'social-run': 2, walk: 4 });
  assert.deepEqual(levels(read, 'festival', 'concert', 'electronic', 'light-art'), [4, 3, 5, 3]);
  assert.deepEqual(levels(read, 'hot-spring', 'beach', 'nature'), [5, 3, 3]);
  assert.deepEqual(levels(read, 'official-race', 'social-run', 'trail'), [3, 2, 3]);
  // Tags that were not on the radar counted like their type.
  assert.deepEqual(levels(read, 'walk', 'short-walk', 'day-walk', 'multi-day-walk'), [4, 4, 4, 4]);
  assert.equal(isApart(read, 'day-walk'), false);
});

test('a family takes the most common level of its details', () => {
  const read = old({ festival: 5, concert: 5, electronic: 5 });
  assert.deepEqual(levels(read, 'music', 'light-art'), [5, 3]);
  assert.deepEqual(['festival', 'light-art'].map((key) => isApart(read, key as InterestKey)), [false, true]);
});

test('what was off in an old radar stays off, with the level it had', () => {
  const read = old({ walk: 5, concert: 4, festival: 1, museum: 1 }, ['walk', 'concert', 'sleep', 'event']);
  assert.deepEqual(levels(read, 'walk', 'day-walk', 'concert', 'festival', 'museum', 'sleep', 'event'), [0, 0, 0, 0, 0, 0, 0]);
  assert.deepEqual(levels(read, 'electronic', 'exhibition', 'official-race'), [3, 3, 3]);
  assert.deepEqual(levels(old({}, ['official-race']), 'official-race', 'trail', 'social-run'), [0, 0, 3]);
  assert.deepEqual(levels(toggle(toggle(read, 'walk'), 'concert'), 'walk', 'day-walk', 'concert'), [5, 5, 4]);
  const lowest = old({ walk: 1 });
  assert.deepEqual(levels(lowest, 'walk', 'day-walk'), [0, 0]);
  assert.deepEqual(levels(toggle(lowest, 'walk'), 'walk', 'day-walk'), [3, 3]);
});

test('an old level for all events goes to each kind of event', () => {
  const read = old({ event: 4, concert: 5 }, [], ['event', 'concert', 'walk']);
  assert.deepEqual(levels(read, 'concert', 'festival', 'film', 'community', 'other', 'museum', 'walk'), [5, 4, 4, 4, 4, 3, 3]);
  const off = old({ event: 1 }, [], ['event', 'concert', 'walk']);
  assert.deepEqual(levels(off, 'event', 'concert', 'film'), [0, 3, 3]);
});

test('settings with families come back as they were', () => {
  const set = toggle(toggle(setLevel(setLevel(DEFAULT_INTERESTS, 'electronic', 5), 'nature', 1), 'concert'), 'event');
  assert.deepEqual(readInterests(structuredClone(set)), set);
  assert.deepEqual(readInterests(structuredClone(old({ festival: 5, walk: 1 }))), old({ festival: 5, walk: 1 }));
});

test('damaged settings are repaired or replaced', () => {
  assert.equal(readInterests(null), DEFAULT_INTERESTS);
  assert.equal(readInterests({ axes: [{ key: 'gone', level: 2 }], off: [] }), DEFAULT_INTERESTS);
  const saved = {
    axes: [{ key: 'music', level: 12 }, { key: 'gone', level: 2 }, { key: 'walk', level: 'high' }, { key: 'event', level: 2 }, { key: 'film', level: 4 }],
    off: ['gone', 'beach', 'beach'],
  };
  const read = readInterests(saved);
  assert.deepEqual(read.axes.map(({ key }) => key), ['music', 'culture', 'local', 'race', 'walk', 'nature', 'sleep', 'film']);
  assert.deepEqual([levels(read, 'music', 'walk', 'film', 'event'), read.off], [[5, 3, 4, 3], ['beach']]);
});

test('a radar set before it had a date is kept, and gives way to a dated one', () => {
  const { axes, off } = setLevel(DEFAULT_INTERESTS, 'walk', 5);
  const undated = readSavedInterests({ axes, off });
  assert.deepEqual(undated, { radar: { axes, off, changedAt: '1970-01-01T00:00:00.000Z' } });
  assert.deepEqual(readSavedInterests(structuredClone(undated)), undated);
});

test('a radar never set is not kept, so that it cannot replace a real one', () => {
  for (const saved of [null, {}, { radar: null }, { radar: { axes: 'damaged', off: [] } }]) {
    assert.deepEqual(readSavedInterests(saved), {});
  }
});
