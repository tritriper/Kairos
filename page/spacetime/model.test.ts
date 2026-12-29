import assert from 'node:assert/strict';
import { test } from 'node:test';
import { heightFinder, HOME, project, spread, toModel } from './model.ts';

const SIZE = { width: 390, height: 480 };

test('one unit is 10 km, also across the date line', () => {
  const [x, y] = toModel({ lat: -41.2, lon: 172.6 });
  assert.ok(Math.abs(x) < 1e-9 && Math.abs(y) < 1e-9);
  const [, north] = toModel({ lat: -40.2, lon: 172.6 });
  assert.ok(Math.abs(north - 11.057) < 1e-6);
  const [chathams] = toModel({ lat: -43.95, lon: -176.55 });
  assert.ok(chathams > 80 && chathams < 95);
});

test('the height is read inside a facet, and is 0 at sea', () => {
  const heightAt = heightFinder({ vertices: [0, 0, 0, 4, 0, 0, 0, 4, 2], faces: [0, 1, 2, 1], coasts: [], shelves: [] });
  assert.ok(Math.abs(heightAt(0.1, 2) - 1) < 1e-9);
  assert.equal(heightAt(3.9, 3.9), 0);
  assert.equal(heightAt(-50, 10), 0);
});

test('on the screen, north is up and further is smaller', () => {
  const { toScreen, middle } = project(SIZE, HOME, [5, 5, 0], 30);
  assert.deepEqual(toScreen([5, 5, 0]), middle);
  const [north, east] = [toScreen([5, 8, 0]), toScreen([8, 5, 0])];
  assert.ok(north.y < middle.y && Math.abs(north.x - middle.x) < 1e-9);
  assert.ok(east.x > middle.x && east.x < SIZE.width, 'the whole radius is on the screen');
  const turned = project(SIZE, { ...HOME, turn: Math.PI / 2 }, [5, 5, 0], 30).toScreen([5, 8, 0]);
  assert.ok(turned.x < middle.x && Math.abs(turned.y - middle.y) < 1e-9);
});

test('what overlaps is pushed apart, the rest stays', () => {
  const [a, b, c] = spread([{ x: 10, y: 10 }, { x: 10, y: 10 }, { x: 200, y: 10 }], 25) as [{ x: number; y: number }, { x: number; y: number }, { x: number; y: number }];
  assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > 24.9);
  assert.deepEqual(c, { x: 200, y: 10 });
});
