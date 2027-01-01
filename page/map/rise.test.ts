import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Matrix4, PerspectiveCamera } from 'three';
import { columnOver, lookFrom, riseAt } from './rise.ts';

const SIZE = { width: 400, height: 600 };

/** A map of the web seen from the south, tilted: its y goes down to the south, so the whole is mirrored as the library does. */
function matrixOf(tilt: number): number[] {
  const camera = new PerspectiveCamera(36.87, SIZE.width / SIZE.height, 0.01, 10);
  const angle = (tilt * Math.PI) / 180;
  camera.up.set(0, Math.cos(angle), Math.sin(angle));
  camera.position.set(0.5, -0.5 - Math.sin(angle), Math.cos(angle));
  camera.lookAt(0.5, -0.5, 0);
  camera.updateMatrixWorld();
  return camera.projectionMatrix.clone().multiply(camera.matrixWorldInverse).multiply(new Matrix4().makeScale(1, -1, 1)).toArray();
}

test('the middle of the ground is in the middle of the screen, at its own size', () => {
  const { x, y, scale } = lookFrom(matrixOf(50), SIZE)([0.5, 0.5, 0])!;
  assert.ok(Math.abs(x - 200) < 1e-6 && Math.abs(y - 300) < 1e-6 && Math.abs(scale - 1) < 1e-6);
});

test('on a tilted map, what is higher is further up the screen, and what is further is smaller', () => {
  const look = lookFrom(matrixOf(50), SIZE);
  assert.ok(look([0.5, 0.5, 0.1])!.y < 300);
  const north = look([0.5, 0.3, 0])!;
  assert.ok(north.y < 300 && north.scale < 1);
  assert.equal(look([0.5, 3, 0]), null);
});

test('the time ends near the top of the screen', () => {
  const look = lookFrom(matrixOf(55), SIZE);
  const height = columnOver([0.5, 0.6], look, 1);
  const top = look([0.5, 0.6, height])!;
  assert.ok(Math.abs(top.y - 56) < 1, String(top.y));
});

test('nothing rises on a flat map, all of it on a tilted one', () => {
  assert.deepEqual([riseAt(0), riseAt(20), riseAt(40), riseAt(60)], [0, 0, 1, 1]);
  assert.ok(riseAt(30) > 0.4 && riseAt(30) < 0.6);
});
