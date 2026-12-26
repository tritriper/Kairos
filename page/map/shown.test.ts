import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Opportunity } from '../../shared/opportunity.ts';
import { DEFAULT_INTERESTS } from '../explore/interests.ts';
import { select } from '../explore/select.ts';
import { shownOnMap } from './shown.ts';

const DAY = '2030-02-16';
const place = (lat: number) => ({ name: 'Taupō', lat, lon: 176.07, exact: true, island: 'north' as const });

function opportunity(id: string, time: Opportunity['time'], part: Partial<Opportunity> = {}): Opportunity {
  return {
    id, type: 'event', tags: [], name: id, summary: null, place: place(-38.69), time, confirmed: true,
    closedUntil: null, minutes: null, price: { kind: 'unknown' }, interest: null, details: {}, officialUrl: null,
    source: { id: 'example', site: 'Example', url: 'https://example.org/', readAt: '2030-01-01T00:00:00Z', expiresAt: '2030-12-31T00:00:00Z' },
    ...part,
  };
}
const on = (day: string): Opportunity['time'] => ({ kind: 'dated', slots: [{ start: day, end: day }] });
const walk = opportunity('long walk', { kind: 'daylight', alertsUrl: null }, { type: 'walk', minutes: { min: 360, max: 360 } });
const concert = opportunity('concert', on(DAY));
const next = opportunity('next week', on('2030-02-23'));
const past = opportunity('last week', on('2030-02-09'));
const far = opportunity('far lake', { kind: 'always' }, { place: place(-41) });
const all = [walk, concert, next, past, far];

const now = `${DAY}T17:00`;
const range = { start: now, end: `${DAY}T23:59` };
const center = { lat: -38.69, lon: 176.07 };
const selection = select(all, {
  area: { ...center, radius: 30 }, range, interests: DEFAULT_INTERESTS, liked: new Set<never>(), isToday: true,
});
const show = (asked?: Opportunity) =>
  shownOnMap(selection, asked, { center, range, now }).map(({ found, when }) => [found.opportunity.id, when]);

test('the map has the opportunities of the list, and knows which ones are too late today', () => {
  assert.deepEqual(show(), [['concert', 'asked'], ['long walk', 'tomorrow']]);
});

test('the one opened from its page is there whatever its date and place, and only once', () => {
  assert.deepEqual(show(concert), show());
  assert.deepEqual(show(far)[0], ['far lake', 'asked']);
  assert.deepEqual(show(next)[0], ['next week', 'later']);
  assert.deepEqual(show(past)[0], ['last week', 'over']);
  assert.equal(show(far).length, 3);
});
