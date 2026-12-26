import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hoursInText } from './hours.ts';

test('reads the ways to write hours', () => {
  assert.deepEqual(hoursInText('8.30am - 12pm'), { from: '08:30', to: '12:00' });
  assert.deepEqual(hoursInText('1.30pm – 5:15pm'), { from: '13:30', to: '17:15' });
  assert.deepEqual(hoursInText('From: 11:00 AM to 03:00 PM'), { from: '11:00', to: '15:00' });
  assert.deepEqual(hoursInText('12am'), { from: '00:00', to: null });
});

test('a text that says more, or nothing, gives no hours', () => {
  for (const text of ['8am - 12pm (winter 9am)', '8 - 12', 'During opening hours', '', null]) {
    assert.equal(hoursInText(text), null, `${text}`);
  }
});
