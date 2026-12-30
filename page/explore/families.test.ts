import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TAGS, TYPES } from '../../shared/vocabulary.ts';
import { detailsOf, FAMILY_KEYS, familyOf, isFamily, type InterestKey } from './families.ts';

test('every tag and every type can be set somewhere, once', () => {
  const details = FAMILY_KEYS.flatMap(detailsOf);
  assert.equal(new Set(details).size, details.length);
  const homeless = ([...Object.keys(TAGS), ...Object.keys(TYPES)] as InterestKey[]).filter((key) => !familyOf(key) && !isFamily(key));
  // An event is told by its tags, or is an « autre événement ».
  assert.deepEqual(homeless, ['event']);
});
