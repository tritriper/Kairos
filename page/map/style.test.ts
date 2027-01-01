import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validateStyleMin } from '@maplibre/maplibre-gl-style-spec';
import { foldedHeight, foldedOpacity, mapStyle, SOURCES } from './style.ts';

const STREETS = 'pmtiles://v1/{z}/{x}/{y}';

for (const isDark of [false, true]) {
  for (const streets of [null, STREETS]) {
    test(`the map can be drawn, ${isDark ? 'dark' : 'light'}, ${streets ? 'with' : 'without'} streets`, () => {
      assert.deepEqual(validateStyleMin(mapStyle({ isDark, streets })).map(({ message }) => message), []);
    });
  }
}

test('without streets, only the relief and what Kairos draws', () => {
  const { sources, layers } = mapStyle({ isDark: false, streets: null });
  assert.deepEqual(Object.keys(sources).toSorted(), ['relief', ...SOURCES].toSorted());
  assert.equal(layers.find(({ id }) => id === 'towns')!.layout!.visibility, 'visible');
});

test('the names of Kairos find room before those of the map', () => {
  const ids = mapStyle({ isDark: false, streets: STREETS }).layers.map(({ id }) => id);
  assert.deepEqual(ids.slice(-2), ['names', 'room']);
});

test('the folded model fills the country and leaves its place to the streets', () => {
  assert.deepEqual([4, 6.3, 7, 14].map(foldedOpacity), [1, 1, 0, 0]);
  const halfway = foldedOpacity(6.65);
  assert.ok(halfway > 0.4 && halfway < 0.6);
});

test('its mountains keep their size on the screen while zooming', () => {
  assert.equal(foldedHeight(4), 1);
  assert.equal(foldedHeight(6) * 2 ** 6, foldedHeight(5) * 2 ** 5);
});
