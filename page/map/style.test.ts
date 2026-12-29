import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validateStyleMin } from '@maplibre/maplibre-gl-style-spec';
import { mapStyle, SOURCES } from './style.ts';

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
