import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hasPageBefore } from './history.ts';

test('a page opened from another one goes back to it', () => {
  assert.equal(hasPageBefore({ usr: null, key: 'k3x', idx: 2 }), true);
});

test('a page opened from a link has nothing to go back to, even after a redirection', () => {
  assert.equal(hasPageBefore(null), false);
  assert.equal(hasPageBefore({ usr: null, key: 'k3x', idx: 0 }), false);
  assert.equal(hasPageBefore({ idx: null }), false);
});
