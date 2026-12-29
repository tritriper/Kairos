import assert from 'node:assert/strict';
import { test } from 'node:test';
import { draftSchema, islandAt, lastMoment, type Draft } from './opportunity.ts';

const draft: Draft = {
  key: '1',
  type: 'event',
  tags: ['festival'],
  name: 'Fête inventée',
  place: { name: 'Taupō', lat: -38.69, lon: 176.07, exact: true },
  time: { kind: 'dated', slots: [{ start: '2030-02-10T15:00', end: '2030-02-10T22:00' }] },
  url: 'https://example.org/fete',
};
const isValid = (changes: object) => draftSchema.safeParse({ ...draft, ...changes }).success;
const isValidSlot = (start: string, end: string) => isValid({ time: { kind: 'dated', slots: [{ start, end }] } });

test('what a source does not know is unknown, not guessed', () => {
  const checked = draftSchema.parse(draft);
  assert.deepEqual(checked.price, { kind: 'unknown' });
  assert.equal(checked.minutes, null);
  assert.equal(checked.interest, null);
});

test('the end day is included, whatever the time of the start', () => {
  assert.ok(isValidSlot('2030-02-10T15:00', '2030-02-10'));
  assert.ok(!isValidSlot('2030-02-10', '2030-02-09'));
});

test('a missing end stays unknown', () => {
  const time = { kind: 'dated' as const, slots: [{ start: '2030-02-10T15:00', end: null }] };
  assert.ok(isValid({ time }));
  assert.equal(lastMoment(time), '2030-02-10T23:59');
});

test('a price range goes up', () => {
  assert.ok(isValid({ price: { kind: 'paid', min: 10, max: null } }));
  assert.ok(!isValid({ price: { kind: 'paid', min: 50, max: 10 } }));
});

test('impossible dates and times with an offset are refused', () => {
  assert.ok(!isValidSlot('2030-02-30', '2030-03-01'));
  assert.ok(!isValidSlot('2030-02-10T15:00Z', '2030-02-10T16:00Z'));
});

test('a place outside New Zealand is refused, the Chatham Islands are not', () => {
  assert.ok(!isValid({ place: { ...draft.place, lat: -33.87, lon: 151.21 } }));
  assert.ok(!isValid({ place: { ...draft.place, lat: Number.NaN } }));
  assert.ok(isValid({ place: { ...draft.place, lat: -43.95, lon: -176.55 } }));
});

test('links other than http are refused', () => {
  assert.ok(!isValid({ url: 'javascript:alert(1)' }));
});

test('the island comes from the position, on both sides of Cook Strait', () => {
  assert.equal(islandAt(-41.29, 174.78), 'north'); // Wellington
  assert.equal(islandAt(-41.28, 174.01), 'south'); // Picton
  assert.equal(islandAt(-40.5, 172.68), 'south'); // Cape Farewell
  assert.equal(islandAt(-39.06, 174.08), 'north'); // New Plymouth
  assert.equal(islandAt(-46.6, 168.34), 'south'); // Bluff
  assert.equal(islandAt(-46.9, 168.13), 'stewart'); // Oban
});

test('the last moment is the end of the latest slot', () => {
  const slots = [{ start: '2030-02-12', end: '2030-02-12' }, { start: '2030-02-10', end: '2030-02-10T22:00' }];
  assert.equal(lastMoment({ kind: 'dated', slots }), '2030-02-12T23:59');
  assert.equal(lastMoment({ kind: 'always' }), null);
});
