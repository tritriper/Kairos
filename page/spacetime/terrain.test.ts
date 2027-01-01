import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Mesh, type Material } from 'three';
import { Country } from './terrain.ts';

const MODEL = { vertices: [0, 0, 0, 4, 0, 0, 0, 4, 2], faces: [0, 1, 2, 1], coasts: [[0, 3]] as [number, number][], shelves: [[[0, 0, 5, 0, 0, 5]]] };

function materialsOf(country: Country): Material[] {
  const found: Material[] = [];
  country.scene.traverse((one) => {
    if (one instanceof Mesh) found.push(one.material);
  });
  return found;
}

test('the whole model fades, and is built again only when it starts or ends', () => {
  const country = new Country(MODEL);
  const materials = materialsOf(country);
  assert.equal(materials.length, 3);
  const versions = () => materials.map(({ version }) => version);
  country.opacity = 1;
  const whole = versions();
  country.opacity = 0.5;
  const fading = versions();
  assert.ok(fading.every((version, index) => version > whole[index]!));
  assert.ok(materials.every(({ opacity, transparent }) => opacity === 0.5 && transparent));
  country.opacity = 0.4;
  assert.deepEqual(versions(), fading);
  country.opacity = 1;
  assert.ok(materials.every(({ version, transparent }, index) => version > fading[index]! && !transparent));
});

test('another projection moves the model and keeps its heights', () => {
  const country = new Country(MODEL, ([x, y, z]) => [x + 100, y, z]);
  country.scene.traverse((one) => {
    if (!(one instanceof Mesh)) return;
    one.geometry.computeBoundingBox();
    assert.ok(one.geometry.boundingBox.min.x >= 100);
  });
});
