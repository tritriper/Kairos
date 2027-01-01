import assert from 'node:assert/strict';
import { test } from 'node:test';
import { datesOf, isPossible, momentOf, rangeOf, withHours } from './moment.ts';

// 2030-02-13 is a Wednesday.
const TODAY = '2030-02-13';
const NOW = `${TODAY}T16:20`;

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

test('chosen dates already begun start now, those entirely over stay as asked', () => {
  assert.deepEqual(rangeOf({ from: '2030-02-10', to: '2030-02-14' }, NOW), { start: NOW, end: '2030-02-14T23:59' });
  assert.deepEqual(rangeOf({ from: '2030-02-13T14:00', to: '2030-02-13T18:00' }, NOW), { start: NOW, end: '2030-02-13T18:00' });
  assert.deepEqual(rangeOf({ from: '2030-02-10', to: '2030-02-11' }, NOW), { start: '2030-02-10T00:00', end: '2030-02-11T23:59' });
});

test('the end follows the start, less than a year or so later', () => {
  assert.ok(isPossible({ from: '2030-02-13', to: '2030-02-13' }));
  assert.ok(isPossible({ from: '2030-02-13T14:00', to: '2030-02-13' }));
  assert.ok(!isPossible({ from: '2030-02-13T14:00', to: '2030-02-13T12:00' }));
  assert.ok(!isPossible({ from: '2030-02-13', to: '2032-02-13' }));
});

test('finer dates start from the shortcut in use', () => {
  assert.deepEqual(datesOf('aujourd-hui', NOW), { from: '2030-02-13', to: '2030-02-13' });
  assert.deepEqual(datesOf('week-end', NOW), { from: '2030-02-15T17:00', to: '2030-02-17' });
});

test('two days touched in any order keep the hours', () => {
  assert.deepEqual(momentOf(['2030-02-22', '2030-02-20'], ['', ''], NOW), { from: '2030-02-20', to: '2030-02-22' });
  assert.deepEqual(momentOf(['2030-02-20', '2030-02-20'], ['14:00', '18:00'], NOW), { from: '2030-02-20T14:00', to: '2030-02-20T18:00' });
});

test('from an evening to a later morning: the first touch is already possible, the second one keeps both hours', () => {
  const hours: [string, string] = ['18:00', '10:00'];
  assert.deepEqual(momentOf(['2030-02-15', '2030-02-15'], hours, NOW), { from: '2030-02-15T18:00', to: '2030-02-15' });
  assert.deepEqual(momentOf(['2030-02-15', '2030-02-17'], hours, NOW), { from: '2030-02-15T18:00', to: '2030-02-17T10:00' });
});

test('today alone stays « today », even read tomorrow', () => {
  assert.equal(momentOf([TODAY, TODAY], ['', ''], NOW), 'aujourd-hui');
  assert.deepEqual(momentOf([TODAY, '2030-02-15'], ['', ''], NOW), { from: TODAY, to: '2030-02-15' });
});

test('hours come and go on the same days', () => {
  const day = datesOf('aujourd-hui', NOW);
  const evening = withHours(day, ['18:00', ''], NOW);
  assert.deepEqual(evening, { from: `${TODAY}T18:00`, to: TODAY });
  assert.equal(withHours(datesOf(evening, NOW), ['', ''], NOW), 'aujourd-hui');
});
