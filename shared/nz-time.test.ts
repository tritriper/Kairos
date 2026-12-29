import assert from 'node:assert/strict';
import { test } from 'node:test';
import { toNzLocal } from './nz-time.ts';

test('an instant becomes New Zealand time, in summer and in winter', () => {
  assert.equal(toNzLocal('2030-01-15T02:00:00Z'), '2030-01-15T15:00');
  assert.equal(toNzLocal('2030-07-15T02:00:00Z'), '2030-07-15T14:00');
});

test('midnight is 00:00 of the new day', () => {
  assert.equal(toNzLocal('2030-01-15T00:00:00+13:00'), '2030-01-15T00:00');
});

test('a time without an offset is refused rather than guessed', () => {
  assert.throws(() => toNzLocal('2030-01-15T02:00:00'), /décalage/);
});
