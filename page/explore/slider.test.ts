import assert from 'node:assert/strict';
import { test } from 'node:test';
import { heldAt, labelsOf, pulled, settled, settledAround, sightOf, slidMoment, toDay, toPixel } from './slider.ts';

const LIMITS = { first: 0, last: 60 };
const PERIOD = { from: 7, to: 12 };

test('the period is seen with days around it, and never before today', () => {
  const sight = sightOf(PERIOD, 340, LIMITS);
  assert.ok(toPixel(7, sight) > 34 && toPixel(12, sight) < 340 - 34);
  assert.equal(sightOf({ from: 0, to: 2 }, 340, LIMITS).first, 0);
  assert.ok(Math.abs(toDay(toPixel(9.3, sight), sight) - 9.3) < 1e-9);
});

test('a long period shrinks the days to stay whole', () => {
  const sight = sightOf({ from: 0, to: 40 }, 340, LIMITS);
  assert.ok(toPixel(40, sight) < 340);
});

test('the days only move when the period would leave', () => {
  const before = sightOf(PERIOD, 340, LIMITS);
  assert.equal(sightOf({ from: 8, to: 13 }, 340, LIMITS, before).first, before.first);
  assert.notEqual(sightOf({ from: 20, to: 25 }, 340, LIMITS, before).first, before.first);
});

test('a finger takes an end, the period or the days beside it', () => {
  const sight = sightOf(PERIOD, 340, LIMITS);
  const at = (day: number, aside = 0) => heldAt(toPixel(day, sight) + aside, PERIOD, sight);
  assert.deepEqual([at(7, -10), at(7, 5), at(9.5), at(12, 10), at(12, 40)], ['from', 'from', 'period', 'to', 'days']);
  // One day alone keeps some room to slide it.
  const day = { from: 7, to: 8 };
  assert.equal(heldAt(toPixel(7.5, sightOf(day, 340, LIMITS)), day, sightOf(day, 340, LIMITS)), 'period');
});

test('what is pulled stays within the limits, at least one day long', () => {
  assert.deepEqual(pulled(PERIOD, 'from', 9, LIMITS), { from: 11, to: 12 });
  assert.deepEqual(pulled(PERIOD, 'from', -9, LIMITS), { from: 0, to: 12 });
  assert.deepEqual(pulled(PERIOD, 'to', -9, LIMITS), { from: 7, to: 8 });
  assert.deepEqual(pulled(PERIOD, 'period', 90, LIMITS), { from: 55, to: 60 });
  assert.deepEqual(pulled(PERIOD, 'days', 5, LIMITS), PERIOD);
});

test('let go, it settles on whole days', () => {
  assert.deepEqual(settled({ from: 7.4, to: 12.4 }, 'period'), { from: 7, to: 12 });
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
