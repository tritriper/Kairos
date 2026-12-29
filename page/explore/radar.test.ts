import assert from 'node:assert/strict';
import { test } from 'node:test';
import { axisAt, levelAt, levelPoint, type Radar } from './radar.ts';

/** The radar on a phone 360 px wide, with the most axes. */
const RADAR: Radar = { x: 180, y: 155, radius: 105, axes: 10 };

test('a finger up to 8 px off still sets the right axis and level', () => {
  for (let axis = 0; axis < RADAR.axes; axis += 1) {
    for (const level of [1, 2, 3, 4, 5]) {
      const [x, y] = levelPoint(RADAR, axis, level);
      for (const [dx, dy] of [[0, 0], [8, 0], [-8, 0], [0, 8], [0, -8]] as const) {
        assert.equal(axisAt(RADAR, x + dx, y + dy), axis, `axis ${axis}, level ${level}`);
        assert.equal(levelAt(RADAR, axis, x + dx, y + dy), level, `axis ${axis}, level ${level}`);
      }
    }
  }
});

test('the centre and the names around the radar belong to no axis', () => {
  assert.equal(axisAt(RADAR, 180, 155), null);
  assert.equal(axisAt(RADAR, 180, 155 - 130), null);
});

test('sliding outside the sector keeps a level between 1 and 5', () => {
  assert.equal(levelAt(RADAR, 0, 180, -500), 5);
  assert.equal(levelAt(RADAR, 0, 180, 500), 1);
});
