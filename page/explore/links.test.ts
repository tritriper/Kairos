import assert from 'node:assert/strict';
import { test } from 'node:test';
import { geoUrl, mapsUrl } from './links.ts';

const place = { name: 'Taupō', lat: -38.69, lon: 176.07, exact: true, island: 'north' as const };

test('an exact place opens at its point, a town by the name of the event', () => {
  assert.equal(mapsUrl({ name: 'Fair', place }), 'https://www.google.com/maps/search/?api=1&query=-38.69%2C176.07');
  const query = new URL(mapsUrl({ name: 'Fair & Sons', place: { ...place, exact: false } })).searchParams.get('query');
  assert.equal(query, 'Fair & Sons, Taupō, New Zealand');
});

test('other map apps get the point and the name', () => {
  assert.equal(geoUrl({ name: 'Lake (north)', place }), 'geo:-38.69,176.07?q=-38.69,176.07(Lake%20(north))');
});
