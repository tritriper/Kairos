import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readHours } from './opening-hours.ts';

// 2030-02-11 is a Monday.
const [MONDAY, TUESDAY, SATURDAY, SUNDAY] = ['2030-02-11', '2030-02-12', '2030-02-16', '2030-02-17'];

test('days, lists of days and several spans', () => {
  const hours = readHours('Mo-Fr 9:00-12:00, 13:00-17:00; Sa,Su 10:00-16:00; PH off')!;
  assert.deepEqual(hours(MONDAY), [
    { start: `${MONDAY}T09:00`, end: `${MONDAY}T12:00` },
    { start: `${MONDAY}T13:00`, end: `${MONDAY}T17:00` },
  ]);
  assert.deepEqual(hours(SUNDAY), [{ start: `${SUNDAY}T10:00`, end: `${SUNDAY}T16:00` }]);
});

test('a rule for public holidays keeps the other days it names', () => {
  assert.equal(readHours('Mo-Sa 09:00-17:00; PH,Su 10:00-16:00')!(SUNDAY).length, 1);
  assert.deepEqual(readHours('10:00-17:00; Su,PH off')!(SUNDAY), []);
  assert.equal(readHours('PH 10:00-16:00'), null);
});

test('a later rule replaces an earlier one', () => {
  const hours = readHours('10:00-17:00; Mo off')!;
  assert.deepEqual(hours(MONDAY), []);
  assert.equal(hours(TUESDAY).length, 1);
});

test('an open end is unknown, a night ends the next day', () => {
  assert.deepEqual(readHours('Sa 07:50+')!(SATURDAY), [{ start: `${SATURDAY}T07:50`, end: null }]);
  assert.deepEqual(readHours('Sa 22:00-02:00')!(SATURDAY), [{ start: `${SATURDAY}T22:00`, end: `${SUNDAY}T02:00` }]);
});

test('ranks count the weekdays of a month', () => {
  const hours = readHours('Tu[1,-1] 12:00-13:00')!;
  const days = ['2030-02-05', '2030-02-12', '2030-02-19', '2030-02-26'];
  assert.deepEqual(days.map((day) => hours(day).length), [1, 0, 0, 1]);
});

test('a range of days can go over Sunday', () => {
  const hours = readHours('Fr-Mo 10:00-16:00')!;
  assert.deepEqual([MONDAY, TUESDAY, SATURDAY].map((day) => hours(day).length), [1, 0, 1]);
});

test('what is not understood is said, not guessed', () => {
  for (const text of ['Nov-Mar 10:00-17:00', 'sunrise-sunset', 'sur rendez-vous', '', 'Mo 25:00-26:00']) {
    assert.equal(readHours(text), null, text);
  }
});
