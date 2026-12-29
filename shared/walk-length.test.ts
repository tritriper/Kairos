import assert from 'node:assert/strict';
import { test } from 'node:test';
import { walkLength } from './walk-length.ts';

const hours = (min: number, max = min) => ({ min: min * 60, max: max * 60 });

test('the tag of a walk comes from its time, and from its distance only when that is enough', () => {
  const cases = [
    [4, hours(1), 'short-walk'], [null, hours(1.5, 3), 'short-walk'], [4, hours(8), 'day-walk'], [6, hours(1), 'day-walk'],
    [20, hours(24), 'day-walk'], [20, hours(24, 48), 'multi-day-walk'], [33, hours(18.5, 48), 'multi-day-walk'],
    [12, null, 'day-walk'], [4, null, null], [88, null, null], [null, null, null],
  ] as const;
  for (const [km, minutes, tag] of cases) assert.equal(walkLength(km, minutes), tag, `${km} km, ${minutes?.min} min`);
});
