import assert from 'node:assert/strict';
import { test } from 'node:test';
import { START, heldAt, labelsOf, pulled, rangeIn, settled, settledAround, sightOf, slidMoment, spread, thrown, toDay, toPixel, touched } from './slider.ts';

const LIMITS = { first: 0, last: 60 };
const PERIOD = { from: 7, to: 12 };

test('the period always starts at the same place: the days move under it', () => {
  for (const from of [0, 7, 7.4, 55]) assert.ok(Math.abs(toPixel(from, sightOf({ from, to: from + 5 }, 340)) - START) < 1e-9);
  const sight = sightOf(PERIOD, 340);
  assert.ok(Math.abs(toDay(toPixel(9.3, sight), sight) - 9.3) < 1e-9);
});

test('a long period shrinks the days to stay whole', () => {
  const sight = sightOf({ from: 0, to: 40 }, 340);
  assert.equal(toPixel(0, sight), START);
  assert.ok(toPixel(40, sight) < 340 - 12);
});

test('a finger takes an end or the days', () => {
  const sight = sightOf(PERIOD, 340);
  const at = (day: number, aside = 0) => heldAt(toPixel(day, sight) + aside, PERIOD, sight);
  assert.deepEqual([at(7, -10), at(7, 5), at(9.5), at(12, 10), at(12, 40)], ['from', 'from', 'days', 'to', 'days']);
  // One day alone keeps some room to slide the days.
  const day = { from: 7, to: 8 };
  assert.equal(heldAt(toPixel(7.5, sightOf(day, 340)), day, sightOf(day, 340)), 'days');
});

test('what is pulled stays within the limits, at least one day long', () => {
  assert.deepEqual(pulled(PERIOD, 'from', 9, LIMITS), { from: 11, to: 12 });
  assert.deepEqual(pulled(PERIOD, 'from', -9, LIMITS), { from: 0, to: 12 });
  assert.deepEqual(pulled(PERIOD, 'to', -9, LIMITS), { from: 7, to: 8 });
  assert.deepEqual(pulled(PERIOD, 'days', 90, LIMITS), { from: 55, to: 60 });
});

test('thrown, the days go on the way of the finger, unless it was slow', () => {
  const sight = { first: 0, unit: 34 };
  assert.ok(thrown(-1, sight) > 6 && thrown(-1, sight) < 7);
  assert.equal(thrown(1, sight), -thrown(-1, sight));
  assert.equal(thrown(-0.05, sight), 0);
});

test('a touched day becomes the first one, even beside an end', () => {
  const sight = sightOf(PERIOD, 340);
  const at = (day: number) => touched(toPixel(day, sight), PERIOD, sight);
  assert.deepEqual([at(6.5), at(9.5), at(12.5), at(14.5)], [-1, 0, 5, 7]);
  assert.deepEqual([at(6.9), at(12.1)], [0, 0]);
});

test('let go, it settles on whole days', () => {
  assert.deepEqual(settled({ from: 7.4, to: 12.4 }, 'days'), { from: 7, to: 12 });
  assert.deepEqual(settled({ from: 7, to: 7.3 }, 'to'), { from: 7, to: 8 });
});

test('the month is named once, over its first day in sight', () => {
  const labels = labelsOf({ first: 0, unit: 34 }, 340, LIMITS, '2030-02-25');
  assert.deepEqual(labels.map(({ above }) => above).slice(0, 6), ['févr.', 'M', 'M', 'J', 'mars', 'S']);
  assert.deepEqual(labels.map(({ number }) => number).slice(3, 6), ['28', '1', '2']);
});

test('narrow days are not all written', () => {
  const labels = labelsOf({ first: 0, unit: 10 }, 340, LIMITS, '2030-02-25');
  assert.deepEqual(labels.map(({ day }) => day).slice(0, 3), [0, 3, 6]);
});

test('the hours stay with the days that slid, the Friday evening only on its day', () => {
  /** A Wednesday. */
  const now = '2030-02-13T12:00';
  const evenings = { from: '2030-02-13T18:00', to: '2030-02-14T22:00' };
  assert.deepEqual(slidMoment({ from: 1, to: 3 }, { from: 0, to: 2 }, evenings, now), { from: '2030-02-14T18:00', to: '2030-02-15T22:00' });
  const weekend = { from: 2, to: 5 };
  assert.deepEqual(slidMoment({ from: 2, to: 4 }, weekend, 'week-end', now), { from: '2030-02-15T17:00', to: '2030-02-16' });
  assert.deepEqual(slidMoment({ from: 3, to: 6 }, weekend, 'week-end', now), { from: '2030-02-16', to: '2030-02-18' });
  assert.equal(slidMoment({ from: 0, to: 1 }, weekend, 'week-end', now), 'aujourd-hui');
});

test('the time stops on the day of what was touched, even when another one is closer', () => {
  assert.deepEqual(settledAround({ from: 12.6, to: 13.6 }, 12.8), { from: 12, to: 13 });
  assert.deepEqual(settledAround({ from: 12.4, to: 13.4 }, 13.2), { from: 13, to: 14 });
  assert.deepEqual(settledAround({ from: 12.4, to: 13.4 }, 12.8), { from: 12, to: 13 });
  assert.deepEqual(settledAround({ from: 12.6, to: 13.6 }, null), { from: 13, to: 14 });
});

test('two fingers that spread shorten the period around the day between them', () => {
  assert.deepEqual(spread({ from: 10, to: 20 }, 2, 15, 31, LIMITS), { from: 12.5, to: 17.5 });
  assert.deepEqual(spread({ from: 10, to: 20 }, 2, 10, 31, LIMITS), { from: 10, to: 15 });
  // Never less than a day, more than what is shown, or out of the days one can slide to.
  assert.deepEqual(spread({ from: 10, to: 12 }, 9, 11, 31, LIMITS), { from: 10.5, to: 11.5 });
  assert.deepEqual(spread({ from: 10, to: 30 }, 0.1, 20, 30, LIMITS), { from: 5, to: 35 });
  assert.deepEqual(spread({ from: 1, to: 5 }, 0.5, 3, 31, LIMITS), { from: 0, to: 8 });
});

test('whole days have their dates', () => {
  assert.deepEqual(rangeIn({ from: 1, to: 3 }, '2030-02-13'), { start: '2030-02-14T00:00', end: '2030-02-15T23:59' });
});
