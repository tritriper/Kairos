import assert from 'node:assert/strict';
import { test } from 'node:test';
import { areaKey, chosenStore, enterArea, lastView, openOn } from './map-store.ts';

const WANAKA = { lat: -44.7, lon: 169.13 };

test('the same area keeps where one looked, another one is first seen whole', () => {
  enterArea('one 30');
  const at = { center: WANAKA, zoom: 9 };
  lastView.at = at;
  assert.equal(enterArea('one 30'), true);
  assert.equal(lastView.at, at);
  assert.equal(enterArea('one 60'), false);
  assert.equal(lastView.at, 'area');
});

test('a phone that trembles stays in the same area', () => {
  assert.equal(areaKey('here', WANAKA, 30), areaKey('here', { lat: -44.7001, lon: 169.1301 }, 30));
  assert.notEqual(areaKey('here', WANAKA, 30), areaKey('here', WANAKA, 60));
  assert.equal(areaKey('here', null, 30), 'country');
});

test('the map opens on what its page asked, not where one looked', () => {
  lastView.at = { center: WANAKA, zoom: 9 };
  openOn('race:1');
  assert.equal(lastView.at, 'asked');
  assert.equal(chosenStore.get().asked, 'race:1');
});
