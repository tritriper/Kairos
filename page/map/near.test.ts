import assert from 'node:assert/strict';
import { test } from 'node:test';
import { nameOf } from './near.ts';

const place = (name: string, lat: number, isFormer = false) =>
  ({ name, kind: 'Town', isFormer, districts: [], lat, lon: 176 });
const PLACES = [place('North', -38), place('South', -38.5), place('Old name', -38.1, true)];

test('a point gets the name of the closest place still in use', () => {
  assert.equal(nameOf({ lat: -38.004, lon: 176 }, PLACES), 'North');
  assert.equal(nameOf({ lat: -38.1, lon: 176 }, PLACES), 'Près de North');
  assert.equal(nameOf({ lat: -38.4, lon: 176 }, PLACES), 'Près de South');
});

test('at sea, no name is better than a wrong one', () => {
  assert.equal(nameOf({ lat: -45, lon: 176 }, PLACES), 'Point choisi');
  assert.equal(nameOf({ lat: -38, lon: 176 }, []), 'Point choisi');
});
