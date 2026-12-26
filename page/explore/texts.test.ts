import assert from 'node:assert/strict';
import { test } from 'node:test';
import { distanceText, durationText, priceText, rangeText, slotText } from './texts.ts';

const DAY = '2030-02-13';

test('a range is told shortly', () => {
  const now = `${DAY}T17:05`;
  assert.equal(rangeText({ start: now, end: `${DAY}T23:59` }, now), 'Mer. 13 févr., dès 17 h 05');
  assert.equal(rangeText({ start: `${DAY}T14:00`, end: `${DAY}T18:00` }, now), 'Mer. 13 févr., 14 h à 18 h');
  assert.equal(rangeText({ start: now, end: '2030-02-19T23:59' }, now), 'Du mer. 13 au mar. 19 févr.');
  assert.equal(rangeText({ start: '2030-02-27T00:00', end: '2030-03-02T18:30' }, now), 'Du mer. 27 févr. au sam. 2 mars 18 h 30');
});

test('a session says what is known, and only that', () => {
  assert.equal(slotText({ start: DAY, end: DAY }, DAY), null);
  assert.equal(slotText({ start: `${DAY}T19:30`, end: null }, DAY), '19 h 30, fin inconnue');
  assert.equal(slotText({ start: `${DAY}T15:00`, end: `${DAY}T22:00` }, DAY), '15 h à 22 h');
  assert.equal(slotText({ start: `${DAY}T22:00`, end: '2030-02-14T03:00' }, DAY), '22 h à 3 h');
  assert.equal(slotText({ start: DAY, end: '2030-02-16' }, DAY), 'jusqu’au sam. 16 févr.');
  assert.equal(slotText({ start: DAY, end: '2030-02-16' }, '2030-02-16'), 'dernier jour');
});

test('durations, prices and distances', () => {
  assert.equal(durationText({ min: 90, max: 90 }), '1 h 30');
  assert.equal(durationText({ min: 240, max: 360 }), '4 à 6 h');
  assert.equal(durationText({ min: 45, max: 120 }), '45 min à 2 h');
  assert.equal(durationText({ min: 1440, max: 4320 }), '1 jour à 3 jours');
  assert.equal(durationText({ min: 2880, max: 4320 }), '2 à 3 jours');
  assert.equal(priceText({ kind: 'unknown' }), null);
  assert.equal(priceText({ kind: 'free' }), 'gratuit');
  assert.equal(priceText({ kind: 'paid', min: 20, max: null }), 'dès 20 $');
  assert.equal(distanceText(0.01), '50 m');
  assert.equal(distanceText(4.46), '4,5 km');
  assert.equal(distanceText(26.7), '27 km');
});
