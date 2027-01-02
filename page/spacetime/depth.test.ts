import assert from 'node:assert/strict';
import { test } from 'node:test';
import { opportunity } from '../explore/example.ts';
import { lookUp } from '../explore/select.ts';
import { depthOf, stepOf } from './depth.ts';
import { groundOf } from './horizon.ts';

const RANGE = { start: '2030-02-13T00:00', end: '2030-02-19T23:59' };
const TAUPO = { lat: -38.69, lon: 176.07 };
const taupo = opportunity('taupo');

test('around a place, the depth is the distance', () => {
  const near = lookUp(taupo, { ...TAUPO, lat: -38.6 }, RANGE, RANGE.start);
  const { of, lines } = depthOf({ ...TAUPO, radius: 20 });
  assert.ok(Math.abs(of(near) - 0.5) < 0.01);
  assert.deepEqual(lines.map(({ text }) => text), ['5 km', '10 km', '15 km', '20 km']);
  assert.equal(lines.at(-1)!.z, 1);
});

test('without a place, the north is at the back', () => {
  const { of, lines } = depthOf(null);
  const z = of(lookUp(taupo, null, RANGE, RANGE.start));
  assert.ok(Math.abs(z - lines.find(({ text }) => text === 'Taupō')!.z) < 0.01);
  assert.deepEqual(lines.map((line) => line.z), lines.map((line) => line.z).toSorted((a, b) => a - b));
});

test('a readable number of lines at every distance', () => {
  for (const radius of [10, 30, 60, 100, 200, 2000]) {
    const count = Math.floor(radius / stepOf(radius));
    assert.ok(count >= 3 && count <= 6, `${radius} km: ${count}`);
  }
});

test('the ground narrows towards the back and stays on the screen', () => {
  for (const days of [1, 3, 7, 14, 31]) {
    const { at, first } = groundOf(390, 480, days);
    const [left, right, back] = [at(0, 0), at(first + days, 0), at(first + days, 1)];
    assert.ok(Math.abs(left.x) < 1e-6 && Math.abs(right.x - 390) < 1e-6, `${days} days`);
    assert.ok(back.y < right.y && back.y > 0 && back.x < right.x);
  }
});

test('from a number of days to the next, the ground never jumps', () => {
  for (const days of [1, 2, 7, 8, 14]) {
    const [whole, near] = [groundOf(390, 480, days), groundOf(390, 480, days + 1e-6)];
    assert.ok(Math.abs(whole.first - near.first) < 1e-3 && Math.abs(whole.unit - near.unit) < 1e-3, String(days));
  }
});
