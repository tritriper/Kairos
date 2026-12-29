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

/** When it closes on each of these days. */
const open = (text: string, ...days: string[]) => days.map((day) => readHours(text)!(day)[0]?.end?.slice(11) ?? null);

test('months and dates come back every year', () => {
  assert.deepEqual(open('Oct-Mar Mo-Su,PH 08:15-18:45; Apr-Sep Mo-Su,PH 08:15-15:45', '2030-03-31', '2030-04-01', '2030-12-31'), ['18:45', '15:45', '18:45']);
  assert.deepEqual(open('Sep-May 08:15-18:45; Jun-Aug closed', '2030-02-11', '2030-08-31'), ['18:45', null]);
  assert.deepEqual(open('Jan-Apr: We 13:15-16:00; Jan-Apr: Th-Su 10:15-15:00', '2030-02-13', '2030-02-14', '2030-02-11', '2030-06-05'), ['16:00', '15:00', null, null]);
  assert.deepEqual(open('Mo-Su,PH 08:15-17:00; Dec 25,26: off', '2030-12-24', '2030-12-25', '2030-12-26'), ['17:00', null, null]);
  assert.deepEqual(open('08:15-17:00; Jun 30,Dec 25 off', '2030-06-30', '2030-06-29'), [null, '17:00']);
  assert.deepEqual(open('Su 11:15-15:00; Dec 27-Jan 20: 11:15-16:30', '2030-12-27', '2031-01-20', '2031-01-21'), ['16:30', '16:30', null]);
});

test('a comma after hours adds hours', () => {
  const hours = readHours('Mo-Fr 10:00-12:00, Mo 14:00-16:00, Sa-Su 11:00-16:00')!;
  assert.deepEqual([MONDAY, TUESDAY, SATURDAY].map((day) => hours(day).map(({ start }) => start.slice(11))), [['10:00', '14:00'], ['10:00'], ['11:00']]);
});

test('a comma before a closed day closes it', () => {
  const hours = readHours('10:00-17:00, Mo off')!;
  assert.deepEqual([hours(MONDAY).length, hours(TUESDAY).length], [0, 1]);
});

test('the reason why it is closed does not matter', () => {
  assert.deepEqual(readHours('closed "for works; until spring"')!(MONDAY), []);
  assert.deepEqual(readHours('10:00-17:00; Dec 25 closed "Christmas Day"')!('2030-12-25'), []);
});

test('what is not understood is said, not guessed', () => {
  for (const text of ['easter 10:00-17:00', 'Nov-Apr Mo-Fr 10:00-17:00, Sa 10:00-12:00', 'Mo-We "by appointment"; Th 10:00-17:00', 'sunrise-sunset', 'sur rendez-vous', '', 'Mo 25:00-26:00']) {
    assert.equal(readHours(text), null, text);
  }
});
