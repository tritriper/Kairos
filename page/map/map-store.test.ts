import assert from 'node:assert/strict';
import { test } from 'node:test';
import { areaKey, areCreditsOpen, enterArea, lastView, openOn, takeAsked } from './map-store.ts';

const WANAKA = { lat: -44.7, lon: 169.13 };

test('the same area keeps where one looked, another one is first seen whole', () => {
  enterArea('one 30');
  const at = { center: WANAKA, zoom: 9, bearing: 0, pitch: 0 };
  lastView.at = at;
  assert.equal(enterArea('one 30'), true);
  assert.equal(lastView.at, at);
  assert.equal(enterArea('one 60'), false);
  assert.equal(lastView.at, 'area');
});

test('a phone that trembles stays in the same area', () => {
  const view = { spot: 'here', radius: 30, onlyFavourites: false } as const;
  assert.equal(areaKey(view, WANAKA), areaKey(view, { lat: -44.7001, lon: 169.1301 }));
  assert.notEqual(areaKey(view, WANAKA), areaKey({ ...view, radius: 60 }, WANAKA));
  assert.equal(areaKey(view, null), 'country');
  assert.notEqual(areaKey({ ...view, onlyFavourites: true }, WANAKA), areaKey(view, WANAKA));
});

test('the map opens on what its page asked, not where one looked', () => {
  lastView.at = { center: WANAKA, zoom: 9, bearing: 0, pitch: 0 };
  openOn('race:1');
  assert.equal(takeAsked(), 'race:1');
  assert.equal(takeAsked(), null, 'only once: the next area is shown whole');
  assert.equal(lastView.at, 'area');
});

test('who the map comes from shows by itself once, and again when the streets arrive', () => {
  assert.ok(areCreditsOpen(null, false) && areCreditsOpen('relief', true) && areCreditsOpen('asked', true));
  assert.ok(!areCreditsOpen('relief', false) && !areCreditsOpen('streets', true) && !areCreditsOpen('streets', false));
});
