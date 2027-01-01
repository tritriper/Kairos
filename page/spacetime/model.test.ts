import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  heightFinder, moved, project, scaleOf, seenFrom, spread, STRAIGHT, toModel, toPoint, toWebMap, viewpointOf, WEB_ORIGIN, WEB_UNIT, whole, type Camera, type Position,
} from './model.ts';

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

test('a position goes to the model and back, also across the date line', () => {
  for (const point of [{ lat: -36.85, lon: 174.76 }, { lat: -46.6, lon: 168.35 }, { lat: -43.95, lon: -176.55 }]) {
    const back = toPoint(toModel(point));
    assert.ok(Math.abs(back.lat - point.lat) < 1e-9 && Math.abs(back.lon - point.lon) < 1e-9);
  }
});

test('on a web map, the model is where the usual formula puts each place, also across the date line', () => {
  for (const { lat, lon } of [{ lat: -36.85, lon: 174.76 }, { lat: -46.6, lon: 168.35 }, { lat: -43.95, lon: 183.45 }]) {
    const [x, y] = toWebMap(toModel({ lat, lon }));
    const sin = Math.sin((lat * Math.PI) / 180);
    const expected = [(lon + 180) / 360, 0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)] as const;
    assert.ok(Math.abs(WEB_ORIGIN[0] + x * WEB_UNIT - expected[0]) < 1e-9);
    assert.ok(Math.abs(WEB_ORIGIN[1] - y * WEB_UNIT - expected[1]) < 1e-9);
  }
});

test('on a web map, heights swell like the ground around them', () => {
  const [, , origin] = toWebMap([0, 0, 2]);
  assert.ok(Math.abs(origin - 2) < 1e-9);
  const [south, north] = [toWebMap([0, -50, 2]), toWebMap([0, 50, 2])];
  assert.ok(south[2] > 2 && north[2] < 2);
});

const FLAT = () => 0;
/** A long ridge, east to west. */
const RIDGE = (_: number, y: number) => Math.max(0, 3 - Math.abs(y - 5));
const near = (a: number, b: number, gap = 0.5) => assert.ok(Math.abs(a - b) < gap, `${a} is not ${b}`);

test('on the screen, north is up and further is smaller', () => {
  const camera: Camera = { ...STRAIGHT, ...whole(SIZE, { ...toPoint([5, 5, 0]), radius: 30 }, FLAT) };
  const { toScreen, middle } = project(SIZE, camera);
  const [center, north, east] = [toScreen([5, 5, 0]), toScreen([5, 8, 0]), toScreen([8, 5, 0])];
  near(center.x, middle.x, 1e-6);
  near(center.y, middle.y, 1e-6);
  assert.ok(north.y < middle.y && Math.abs(north.x - middle.x) < 1e-6);
  assert.ok(east.x > middle.x && east.x < SIZE.width, 'the whole radius is on the screen');
  const turned = project(SIZE, { ...camera, turn: Math.PI / 2 }).toScreen([5, 8, 0]);
  assert.ok(turned.x < middle.x && Math.abs(turned.y - middle.y) < 1e-6);
});

test('the zoom is the one of the web maps', () => {
  // 100 km on the ground, near Wellington, against the same formula as MapLibre.
  const [center, zoom] = [{ lat: -41, lon: 174 }, 7];
  const degrees = 100 / 111.32 / Math.cos((41 * Math.PI) / 180);
  near(scaleOf({ center, zoom }) * 10, (degrees / 360) * 512 * 2 ** zoom, 0.01);
});

test('what the model shows is found again after the map', () => {
  const viewpoint = { center: { lat: -44.7, lon: 169.13 }, zoom: 9.3 };
  const back = viewpointOf(seenFrom(viewpoint, RIDGE));
  near(back.center.lat, viewpoint.center.lat, 1e-9);
  near(back.center.lon, viewpoint.center.lon, 1e-9);
  near(back.zoom, viewpoint.zoom, 1e-9);
});

test('a street seen from very close stops at what the model can show', () => {
  const center = { lat: -41.29, lon: 174.78 };
  const { scale } = seenFrom({ center, zoom: 17 }, FLAT);
  assert.ok(scale < scaleOf({ center, zoom: 17 }));
  assert.equal(seenFrom({ center, zoom: 18 }, FLAT).scale, scale);
});

test('a pixel finds the ground it shows, a summit before what it hides', () => {
  const { toScreen, toGround } = project(SIZE, { turn: 0.4, tilt: 0.5, at: [0, 0, 0], scale: 40 });
  const summit: Position = [1, 5, 3];
  const ground = toGround(toScreen(summit), RIDGE);
  for (const axis of [0, 1, 2] as const) near(ground[axis], summit[axis], 0.01);
  const behind = toScreen([1, 9, 0]);
  const [x, y, z] = toGround(behind, RIDGE);
  assert.ok(y < 9 && Math.abs(z - RIDGE(x, y)) < 0.01, 'the ridge hides it');
});

test('the ground stays under the fingers that move, spread and turn', () => {
  const camera: Camera = { turn: 0.3, tilt: 0.7, at: [2, 4, RIDGE(2, 4)], scale: 30 };
  const [from, to] = [{ x: 100, y: 150 }, { x: 170, y: 260 }];
  const held = project(SIZE, camera).toGround(from, RIDGE);
  const next = moved(SIZE, camera, { from, to, factor: 1.4, turn: 0.5 }, RIDGE);
  const now = project(SIZE, next).toScreen(held);
  near(now.x, to.x);
  near(now.y, to.y);
  near(next.scale, 42, 1e-9);
  // The model turns the way the fingers do: what was up goes right.
  const [center, up] = [project(SIZE, next).toScreen([0, 0, 0]), project(SIZE, next).toScreen([0, 1, 0])];
  const [center0, up0] = [project(SIZE, camera).toScreen([0, 0, 0]), project(SIZE, camera).toScreen([0, 1, 0])];
  assert.ok((up.x - center.x) / next.scale > (up0.x - center0.x) / camera.scale);
});

test('what overlaps is pushed apart, the rest stays', () => {
  const [a, b, c] = spread([{ x: 10, y: 10 }, { x: 10, y: 10 }, { x: 200, y: 10 }], 25) as [{ x: number; y: number }, { x: number; y: number }, { x: number; y: number }];
  assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > 24.9);
  assert.deepEqual(c, { x: 200, y: 10 });
});
