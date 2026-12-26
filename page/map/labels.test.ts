import assert from 'node:assert/strict';
import { test } from 'node:test';
import { placeLabels } from './labels.ts';

const label = (item: string, ...corners: [number, number][]) =>
  ({ item, width: 50, height: 10, corners: corners.map(([x, y]) => ({ x, y })) });

test('labels never cover a point nor each other, and the first ones choose first', () => {
  const placed = placeLabels(
    [label('city', [0, 0], [20, 0]), label('town', [60, 0], [60, 20]), label('hamlet', [10, 5])],
    [{ x: 0, y: 0, width: 10, height: 10 }],
  );
  assert.deepEqual(placed, [
    { item: 'city', at: { x: 20, y: 0 } },
    { item: 'town', at: { x: 60, y: 20 } },
  ]);
});
