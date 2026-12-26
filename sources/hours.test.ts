import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hoursInText, slotOn } from './hours.ts';

test('reads the ways to write hours', () => {
  assert.deepEqual(hoursInText('8.30am - 12pm'), { from: '08:30', to: '12:00' });
  assert.deepEqual(hoursInText('1.30pm – 5:15pm'), { from: '13:30', to: '17:15' });
  assert.deepEqual(hoursInText('From: 11:00 AM to 03:00 PM'), { from: '11:00', to: '15:00' });
  assert.deepEqual(hoursInText('12am'), { from: '00:00', to: null });
  assert.deepEqual(hoursInText('8.30pm - late'), { from: '20:30', to: null });
});

test('a night that ends after midnight ends on the next day', () => {
  assert.deepEqual(slotOn('2030-12-31', { from: '21:30', to: '01:00' }), {
    start: '2030-12-31T21:30', end: '2031-01-01T01:00',
  });
  assert.deepEqual(slotOn('2030-12-31', { from: '21:30', to: null }), { start: '2030-12-31T21:30', end: null });
  assert.deepEqual(slotOn('2030-12-31', null), { start: '2030-12-31', end: '2030-12-31' });
});

test('a text that says more, or nothing, gives no hours', () => {
  for (const text of ['8am - 12pm (winter 9am)', '8 - 12', 'During opening hours', '', null]) {
    assert.equal(hoursInText(text), null, `${text}`);
  }
});
