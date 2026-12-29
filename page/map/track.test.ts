import assert from 'node:assert/strict';
import { test } from 'node:test';
import { decodeLine } from './track.ts';

test('a line gives its points, without the altitude', () => {
  // The example of the polyline format, with an altitude of 10, 20 then 15 m after each point.
  assert.deepEqual(decodeLine('_p~iF~ps|US_ulLnnqCS_mqNvxq`@H'), [[38.5, -120.2], [40.7, -120.95], [43.252, -126.453]]);
});

test('a line cut in the middle does not block the page', () => {
  assert.ok(decodeLine('_p~iF~ps|U').length <= 1);
});
