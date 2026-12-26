import assert from 'node:assert/strict';
import { test } from 'node:test';
import { datesOf, isPossible, problemOf, rangeOf, withStart } from './moment.ts';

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

test('another first day keeps the length and the hours', () => {
  const dates = { from: '2030-02-15T14:00', to: '2030-02-17' };
  assert.deepEqual(withStart('2030-02-27T14:00', dates, dates, TODAY), { from: '2030-02-27T14:00', to: '2030-03-01' });
  const refused = { from: '2030-02-16', to: '2030-02-15T18:00' };
  assert.deepEqual(withStart('2030-02-27', refused, dates, TODAY), { from: '2030-02-27', to: '2030-03-01T18:00' });
  assert.deepEqual(withStart('2030-02-15T16:00', dates, dates, TODAY), { from: '2030-02-15T16:00', to: '2030-02-17' });
});

test('a date typed digit after digit does not stretch the range', () => {
  const inUse = { from: TODAY, to: TODAY };
  let shown = inUse;
  for (const typed of ['2030-01-13', '2030-01-05', '0002-01-05', '0203-01-05']) {
    shown = withStart(typed, shown, inUse, TODAY);
    assert.equal(problemOf(shown, inUse, TODAY), 'Ce début est déjà passé.');
  }
  assert.deepEqual(withStart('2031-01-05', shown, inUse, TODAY), { from: '2031-01-05', to: '2031-01-05' });
});

test('dates that cannot be used say why, those already begun can change', () => {
  const inUse = { from: '2030-02-10', to: '2030-02-14' };
  const problem = (from: string, to: string) => problemOf({ from, to }, inUse, TODAY);
  assert.equal(problem('2030-02-10', '2030-02-20'), null);
  assert.equal(problem('2030-02-16', '2030-02-15'), 'La fin doit venir après le début.');
  assert.equal(problem('2030-02-16', '2032-02-15'), 'Un an au plus entre le début et la fin.');
});
