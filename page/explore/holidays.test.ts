import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { PlaceName } from '../../shared/place-name.ts';
import { weekdayOf } from './days.ts';
import { holidaysIn } from './holidays.ts';

const YEAR = { start: '2027-01-01T00:00', end: '2027-12-31T23:59' };
const place = (name: string, lat: number, lon: number, ...districts: string[]): PlaceName =>
  ({ name, kind: 'Town', isFormer: false, districts, lat, lon });
const PLACES = [
  place('Dunedin', -45.87, 170.5, 'Dunedin City'),
  place('Queenstown', -45.03, 168.66, 'Queenstown-Lakes District'),
  place('Taupō', -38.69, 176.07, 'Taupo District'),
  place('Wellington', -41.29, 174.78, 'Wellington City'),
  place('Nelson', -41.27, 173.28, 'Nelson City'),
  place('New Plymouth', -39.07, 174.08, 'New Plymouth District'),
  place('Invercargill', -46.41, 168.35, 'Invercargill City'),
  place('Timaru', -44.4, 171.25, 'Timaru District'),
  place('Hokitika', -42.72, 170.97, 'Westland District'),
  place('Waitangi', -43.95, -176.56, 'Chatham Islands Territory'),
  place('Kaikōura', -42.4, 173.68, 'Kaikoura District'),
  place('Waipukurau', -39.99, 176.55, 'Central Hawke\'s Bay District'),
  place('Ōpōtiki', -38.01, 177.29, 'Ōpōtiki District'),
  place('South Island', -45.8, 170.4, 'Dunedin City', 'Christchurch City'),
];
const names = (range: typeof YEAR, center: Parameters<typeof holidaysIn>[1] = null) => holidaysIn(range, center, PLACES).map(({ name }) => name);
const anniversaries = (lat: number, lon: number) => names(YEAR, { lat, lon }).filter((name) => name.startsWith('anniversaire'));
const day = (date: string) => ({ start: `${date}T00:00`, end: `${date}T23:59` });

test('a holiday on a weekend shows on its day and on the day it moves to', () => {
  assert.deepEqual(names(day('2027-04-25')), ['ANZAC Day']);
  assert.deepEqual(names(day('2027-04-24')), []);
  assert.deepEqual(names(day('2027-04-26')), ['ANZAC Day, reporté']);
});

test('what is left of the day still belongs to it, and several days are in order', () => {
  assert.deepEqual(names({ start: '2027-12-25T18:30', end: '2027-12-27T12:00' }), ['Noël', 'Boxing Day', 'Noël, reporté']);
});

test('the anniversary of a region only shows around a place of that region', () => {
  assert.deepEqual(names(day('2027-09-27')), []);
  assert.deepEqual(names(day('2027-09-27'), { lat: -44.4, lon: 171.2 }), ['anniversaire de South Canterbury']);
  assert.deepEqual(anniversaries(-45.9, 170.4), ['anniversaire d’Otago']);
  assert.deepEqual(anniversaries(-45, 168.7), ['anniversaire d’Otago']);
  assert.deepEqual(anniversaries(-38.7, 176), ['anniversaire d’Auckland']);
});

test('councils are found with or without their macrons and apostrophes, and may be between two regions', () => {
  assert.deepEqual(anniversaries(-38, 177.3), ['anniversaire d’Auckland']);
  assert.deepEqual(anniversaries(-40, 176.5), ['anniversaire de Hawke’s Bay']);
  assert.deepEqual(anniversaries(-42.4, 173.7), ['anniversaire de Marlborough', 'anniversaire de Canterbury']);
});

test('without the place names, only the national ones show', () => {
  assert.deepEqual(holidaysIn(day('2027-09-27'), { lat: -44.4, lon: 171.25 }, []), []);
});

test('each day moved is a working day, and each one of a fixed weekday falls on it', () => {
  const all = [null, ...PLACES].flatMap((center) => holidaysIn(YEAR, center, PLACES));
  for (const { name, day: date } of all.filter((one) => one.name.endsWith('reporté'))) assert.ok(weekdayOf(date) < 5, name);
  const others: Record<string, number> = { 'anniversaire de Southland': 1, 'anniversaire de Canterbury': 4, 'anniversaire de Hawke’s Bay': 4 };
  const regional = all.filter((one) => one.name.startsWith('anniversaire'));
  assert.equal(new Set(regional.map(({ name }) => name)).size, 12);
  for (const { name, day: date } of regional) assert.equal(weekdayOf(date), others[name] ?? 0, name);
  const weekday = (name: string) => weekdayOf(all.find((one) => one.name === name)!.day);
  assert.deepEqual(['Vendredi saint', 'lundi de Pâques', 'King’s Birthday', 'Matariki', 'Labour Day'].map(weekday), [4, 0, 0, 4, 0]);
});
