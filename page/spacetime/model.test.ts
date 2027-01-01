import assert from 'node:assert/strict';
import { test } from 'node:test';
import { toModel, toPoint, toWebMap, WEB_ORIGIN, WEB_UNIT } from './model.ts';

test('one unit is 10 km, also across the date line', () => {
  const [x, y] = toModel({ lat: -41.2, lon: 172.6 });
  assert.ok(Math.abs(x) < 1e-9 && Math.abs(y) < 1e-9);
  const [, north] = toModel({ lat: -40.2, lon: 172.6 });
  assert.ok(Math.abs(north - 11.057) < 1e-6);
  const [chathams] = toModel({ lat: -43.95, lon: -176.55 });
  assert.ok(chathams > 80 && chathams < 95);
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
