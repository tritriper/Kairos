import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rangeOf } from './moment.ts';

// 2030-02-13 is a Wednesday.
const NOW = '2030-02-13T16:20';

test('today and the 7 days start now: what is over is left out', () => {
  assert.deepEqual(rangeOf('aujourd-hui', NOW), { start: NOW, end: '2030-02-13T23:59' });
  assert.deepEqual(rangeOf('semaine', NOW), { start: NOW, end: '2030-02-19T23:59' });
});

test('tomorrow is the whole next day, across a month', () => {
  assert.deepEqual(rangeOf('demain', '2030-02-28T10:00'), { start: '2030-03-01T00:00', end: '2030-03-01T23:59' });
});

test('the weekend starts on Friday evening, or now once it has begun', () => {
  assert.deepEqual(rangeOf('week-end', NOW), { start: '2030-02-15T17:00', end: '2030-02-17T23:59' });
  assert.deepEqual(rangeOf('week-end', '2030-02-17T09:00'), { start: '2030-02-17T09:00', end: '2030-02-17T23:59' });
});

test('days without hours are taken whole, hours are kept', () => {
  assert.deepEqual(rangeOf({ from: '2030-02-20', to: '2030-02-22' }, NOW), { start: '2030-02-20T00:00', end: '2030-02-22T23:59' });
  const afternoon = { from: '2030-02-20T14:00', to: '2030-02-20T18:00' };
  assert.deepEqual(rangeOf(afternoon, NOW), { start: afternoon.from, end: afternoon.to });
});
