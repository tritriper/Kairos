import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readTime, type Listing } from './time.ts';

// 2030-02-02 is a Saturday.
const listing = (changes: Partial<Listing>): Listing => ({
  start: '2030-02-02', end: '2030-02-02', next: '2030-02-02', times: null, frequency: null, isSingle: false, ...changes,
});
const single = (changes: Partial<Listing>) => readTime(listing({ isSingle: true, ...changes }));

function slots(changes: Partial<Listing>): [string, string | null][] {
  const { time } = readTime(listing(changes));
  assert.equal(time.kind, 'dated');
  return time.kind === 'dated' ? time.slots.map((s) => [s.start, s.end]) : [];
}

const days = (frequency: string, end: string) => slots({ frequency, end }).map(([start]) => start.slice(5));

test('hours are read however the organiser wrote them', () => {
  const cases: [string, string, string | null][] = [
    ['7pm', 'T19:00', null],
    ['7.30pm', 'T19:30', null],
    ['12PM', 'T12:00', null],
    ['Starting: 9:00 AM', 'T09:00', null],
    ['From: 11:00 AM to 03:00 PM', 'T11:00', 'T15:00'],
    ['9am - 4:30pm', 'T09:00', 'T16:30'],
    ['5 pm – 6.25 pm nightly', 'T17:00', 'T18:25'],
    ['Daily 10.00am - 4.00pm', 'T10:00', 'T16:00'],
  ];
  for (const [times, from, to] of cases) {
    assert.deepEqual(slots({ times }), [[`2030-02-02${from}`, to && `2030-02-02${to}`]], times);
  }
});

test('a text that says more than hours leaves the whole day', () => {
  for (const times of ['During opening hours', '2:00-3:00pm & later', 'Sunday, 10.15am - 2.45pm', 'Start from 7am']) {
    assert.deepEqual(slots({ times }), [['2030-02-02', '2030-02-02']], times);
  }
});

test('an evening that goes past midnight ends the next day', () => {
  assert.deepEqual(slots({ times: 'From: 9:15 PM to 2:30 AM' }), [['2030-02-02T21:15', '2030-02-03T02:30']]);
});

test('a single event listed until the next day is on its first day only', () => {
  const evening = single({ end: '2030-02-03', times: '7.30pm' });
  assert.deepEqual(evening.time, { kind: 'dated', slots: [{ start: '2030-02-02T19:30', end: null }] });
  const unknown = single({ end: '2030-02-03' });
  assert.deepEqual(unknown.time, { kind: 'dated', slots: [{ start: '2030-02-02', end: null }] });
});

test('days picked one by one: two in a row are both real, more are to be confirmed', () => {
  assert.deepEqual(slots({ end: '2030-02-03', times: '9am' }), [
    ['2030-02-02T09:00', null],
    ['2030-02-03T09:00', null],
  ]);
  const { time, confirmed } = readTime(listing({ end: '2030-02-20', times: '9am' }));
  assert.deepEqual(time, { kind: 'dated', slots: [{ start: '2030-02-02', end: '2030-02-20' }] });
  assert.equal(confirmed, false);
});

test('an event of several days gives one slot, or one per day when its hours are known', () => {
  const daily = { end: '2030-02-04', frequency: 'Recurring daily' };
  assert.deepEqual(slots(daily), [['2030-02-02', '2030-02-04']]);
  assert.equal(readTime(listing(daily)).confirmed, true);
  assert.deepEqual(slots({ ...daily, times: '10am - 4pm' }).map(([start]) => start), [
    '2030-02-02T10:00', '2030-02-03T10:00', '2030-02-04T10:00',
  ]);
});

test('a rhythm with an end gives its real days', () => {
  assert.deepEqual(days('Recurring weekly on Friday', '2030-02-20'), ['02-08', '02-15']);
  assert.deepEqual(days('Recurring every week day', '2030-02-06'), ['02-04', '02-05', '02-06']);
  assert.deepEqual(days('Recurring monthly on the 3rd Saturday', '2030-04-30'), ['02-16', '03-16', '04-20']);
  assert.deepEqual(days('Recurring monthly on the last Tuesday', '2030-04-30'), ['02-26', '03-26', '04-30']);
});

test('a rhythm without an end is recurring, closed until its first day', () => {
  const open = { end: null, start: '2029-01-06', times: '8.20am' };
  assert.deepEqual(readTime(listing({ ...open, frequency: 'Recurring weekly on Saturday' })), {
    time: { kind: 'recurring', hours: 'Sa 08:20+' }, closedUntil: null,
  });
  const first = { end: null, times: '12pm - 1pm', frequency: 'Recurring monthly on the last Tuesday' };
  assert.deepEqual(readTime(listing({ ...first, start: '2030-02-26', next: '2030-02-26' })), {
    time: { kind: 'recurring', hours: 'Tu[-1] 12:00-13:00' }, closedUntil: '2030-02-26',
  });
  // Without hours it must never look open.
  const { time } = readTime(listing({ end: null, frequency: 'Recurring weekly on Monday and Friday' }));
  assert.deepEqual(time, { kind: 'recurring', hours: null });
});

test('a yearly event, or a rhythm we cannot read, gives its next day', () => {
  for (const frequency of ['Recurring on the last Saturday of November', 'Recurring weekly on Someday', null]) {
    assert.deepEqual(slots({ end: null, start: '2029-02-03', frequency }), [['2030-02-02', '2030-02-02']]);
  }
});

test('a long repetition keeps its next days only, never a period that looks open every day', () => {
  const weekly = { start: '2028-01-01', end: '2030-04-27', frequency: 'Recurring weekly on Saturday', times: '9am' };
  const found = slots(weekly);
  assert.deepEqual([found.length, found[0]![0]], [13, '2030-02-02T09:00']);
  assert.equal(slots({ end: '2031-02-02', frequency: 'Recurring daily', times: '9am' }).length, 100);
});
