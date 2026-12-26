import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sunTimes } from './sun.ts';

const close = (actual: number, hours: number, minutes: number) =>
  assert.ok(Math.abs(actual - hours * 60 - minutes) <= 5, `${actual} min, expected ${hours}:${minutes}`);

test('sunrise and sunset match the almanac, in summer and in winter', () => {
  // Wellington at the solstices: the sun follows almost the same clock every year.
  const summer = sunTimes('2030-12-22', -41.29, 174.78);
  close(summer.rise, 5, 45);
  close(summer.set, 20, 53);
  const winter = sunTimes('2030-06-21', -41.29, 174.78);
  close(winter.rise, 7, 47);
  close(winter.set, 16, 58);
});

test('east of the date line, the Chatham Islands keep the same day', () => {
  const { rise, set } = sunTimes('2030-06-21', -43.95, -176.55);
  assert.ok(rise > 6 * 60 && rise < 8 * 60 && set > 15 * 60 && set < 17 * 60);
});
