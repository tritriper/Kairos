import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addMonths, cellsOf, monthOf } from './month.ts';

test('months follow each other across a year', () => {
  assert.equal(monthOf('2030-02-13'), '2030-02-01');
  assert.equal(addMonths('2030-12-01', 1), '2031-01-01');
  assert.equal(addMonths('2030-01-01', -1), '2029-12-01');
});

test('a month starts under its weekday and has all its days', () => {
  // 2030-02-01 is a Friday.
  const cells = cellsOf('2030-02-01');
  assert.deepEqual(cells.slice(0, 5), [null, null, null, null, '2030-02-01']);
  assert.equal(cells.length, 4 + 28);
  assert.equal(cells.at(-1), '2030-02-28');
  assert.equal(cellsOf('2028-02-01').at(-1), '2028-02-29');
});
