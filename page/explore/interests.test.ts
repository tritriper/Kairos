import assert from 'node:assert/strict';
import { test } from 'node:test';
import { merge } from '../../shared/personal.ts';
import { changeRadar, DEFAULT_INTERESTS, MAX_AXES, MIN_AXES, readInterests, readSavedInterests, setLevel, toggle, toggleAxis } from './interests.ts';

const levelOf = (interests: typeof DEFAULT_INTERESTS, key: string) => interests.axes.find((axis) => axis.key === key)?.level;

test('turning an interest off keeps its level', () => {
  const raised = setLevel(DEFAULT_INTERESTS, 'walk', 5);
  const off = toggle(raised, 'walk');
  assert.deepEqual(off.off, ['walk']);
  assert.equal(levelOf(toggle(off, 'walk'), 'walk'), 5);
  assert.deepEqual(toggle(off, 'walk').off, []);
});

test('setting a level turns the interest on, between 1 and 5', () => {
  const set = setLevel(toggle(DEFAULT_INTERESTS, 'concert'), 'concert', 9);
  assert.equal(levelOf(set, 'concert'), 5);
  assert.deepEqual(set.off, []);
});

test('the radar keeps between 3 and 10 interests', () => {
  assert.equal(DEFAULT_INTERESTS.axes.length, MAX_AXES);
  assert.equal(toggleAxis(DEFAULT_INTERESTS, 'beach'), DEFAULT_INTERESTS);
  let few = DEFAULT_INTERESTS;
  for (const { key } of DEFAULT_INTERESTS.axes) few = toggleAxis(few, key);
  assert.equal(few.axes.length, MIN_AXES);
  assert.equal(levelOf(toggleAxis(few, 'beach'), 'beach'), 3);
});

test('a tag removed from the radar does not stay off, a type does', () => {
  const off = toggle(toggle(DEFAULT_INTERESTS, 'concert'), 'walk');
  assert.deepEqual(toggleAxis(toggleAxis(off, 'concert'), 'walk').off, ['walk']);
});

test('settings saved by another version are repaired or replaced', () => {
  assert.equal(readInterests(null), DEFAULT_INTERESTS);
  assert.equal(readInterests({ axes: [{ key: 'gone', level: 2 }], off: [] }), DEFAULT_INTERESTS);
  const saved = {
    axes: [{ key: 'gone', level: 2 }, { key: 'film', level: 12 }, { key: 'walk', level: 2 }, { key: 'beach', level: 1 }],
    off: ['gone', 'beach'],
  };
  assert.deepEqual(readInterests(saved), {
    axes: [{ key: 'film', level: 5 }, { key: 'walk', level: 2 }, { key: 'beach', level: 1 }],
    off: ['beach'],
  });
});

test('a radar set before it had a date is kept, and gives way to a dated one', () => {
  const { axes, off } = setLevel(DEFAULT_INTERESTS, 'walk', 5);
  const old = readSavedInterests({ axes, off });
  assert.deepEqual(old, { radar: { axes, off, changedAt: '1970-01-01T00:00:00.000Z' } });
  assert.deepEqual(readSavedInterests(structuredClone(old)), old);
});

test('a radar never set is not kept, so that it cannot replace a real one', () => {
  for (const saved of [null, {}, { radar: null }, { radar: { axes: 'damaged', off: [] } }]) {
    assert.deepEqual(readSavedInterests(saved), {});
  }
});

test('on a phone installed again, a radar changed before the first exchange gives way to the real one', () => {
  const real = changeRadar({}, { radar: { ...DEFAULT_INTERESTS, changedAt: '2026-01-01T00:00:00.000Z' } }, setLevel(DEFAULT_INTERESTS, 'walk', 5));
  let fresh = changeRadar({}, {}, toggle(DEFAULT_INTERESTS, 'event'));
  fresh = changeRadar(fresh, {}, toggle(DEFAULT_INTERESTS, 'race'));
  assert.deepEqual(merge(real, fresh), real);
  assert.deepEqual(merge({}, fresh).radar!.off, ['race']);
});

test('once exchanged, the latest change of the radar wins', () => {
  const first = changeRadar({}, {}, setLevel(DEFAULT_INTERESTS, 'walk', 5));
  const second = changeRadar(first, first, setLevel(DEFAULT_INTERESTS, 'walk', 1));
  assert.ok(Date.parse(second.radar!.changedAt) > Date.now() - 60_000);
  assert.deepEqual(merge(first, second), second);
});
