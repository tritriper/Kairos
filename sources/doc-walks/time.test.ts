import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readWalkTime, type Route } from './time.ts';

const range = (text: string, route: Route = 'loop', km: number | null = null) => {
  const time = readWalkTime(text, route, km);
  return time && [time.minutes.min, time.minutes.max];
};

test('the ways DOC writes a time', () => {
  assert.deepEqual(range('45 min'), [45, 45]);
  assert.deepEqual(range('2 hr 30 min'), [150, 150]);
  assert.deepEqual(range('3.5 hr'), [210, 210]);
  assert.deepEqual(range('10 - 20 min'), [10, 20]);
  assert.deepEqual(range('3 – 4 hour loop'), [180, 240]);
  assert.deepEqual(range('1 hr 30 min to 2 hrs return'), [90, 120]);
  assert.deepEqual(range('20 min - 3 hr'), [20, 180]);
  assert.deepEqual(range('5 - 7 hr 30 min'), [300, 450]);
  assert.deepEqual(range('2–3 days'), [2880, 4320]);
  assert.deepEqual(range('1 day'), [1440, 1440]);
});

test('a time that says more is not guessed', () => {
  for (const text of ['', '4 + hrs', 'Various: 5 min - 3 hr', '2 hr to the trig', '30 m', '3 hr | at your leisure', '7 - 5 hr', '0 min']) {
    assert.equal(range(text), null, text);
  }
});

test('the way out only is doubled when the walk comes back the same way', () => {
  const time = readWalkTime('2 - 3 hr one way', 'return', null)!;
  assert.deepEqual(time.minutes, { min: 240, max: 360 });
  assert.match(time.note!, /doublée/);
  assert.deepEqual(range('2 hr return', 'return', 8), [120, 120]);
});

test('a track with two ends counts the way back at most', () => {
  const time = readWalkTime('5 - 6 hr one way', 'one-way', 15)!;
  assert.deepEqual(time.minutes, { min: 300, max: 720 });
  assert.match(time.note!, /revenir à pied/);
  assert.deepEqual(range('6 hr', 'one-way'), [360, 720]);
  assert.deepEqual(range('6 hr return', 'one-way'), [360, 360]);
  assert.deepEqual(range('2-3 days', 'one-way'), [2880, 4320]);
});

test('twelve hours each way are two days, never one', () => {
  assert.deepEqual(range('9–12 hr one way', 'one-way'), [540, 2880]);
  assert.deepEqual(range('8–10 hr one way', 'one-way'), [480, 1200]);
  assert.deepEqual(range('12 hr one way', 'return'), [2880, 2880]);
});

test('a doubt between one way and return gives a wide range', () => {
  assert.deepEqual(range('2 hr one way', null), [120, 240]);
  assert.deepEqual(range('4 - 5 hr', null), [240, 600]);
  assert.match(readWalkTime('4 - 5 hr', null, null)!.note!, /pas précisé/);
  assert.deepEqual(range('4 hr return', null), [240, 240]);
  // 14 km in 2 hours: more likely the 7 km out.
  assert.deepEqual(range('2 hr', 'return', 14), [120, 240]);
  assert.deepEqual(range('4 hr', 'return', 14), [240, 240]);
});

test('a time impossible for the distance is that of a part of the track', () => {
  assert.equal(range('1 hr', 'loop', 20), null);
});

test('several tracks on one page give the shortest and the longest', () => {
  const time = readWalkTime('30 min | 1 hr | 3 hr', 'loop', null)!;
  assert.deepEqual(time.minutes, { min: 30, max: 180 });
  assert.match(time.note!, /Plusieurs/);
});
