import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { PlaceName } from '../../shared/place-name.ts';
import { placeSearch, placeText } from './place-search.ts';

const place = (name: string, kind: string, district: string, lat = -40, isFormer = false): PlaceName => ({
  name, kind, isFormer, districts: [district], lat, lon: 175,
});
const search = placeSearch([
  place('Taupō Bay', 'Locality', 'Far North District', -35),
  place('Taupō', 'Town', 'Taupo District', -38.7),
  place('Wānaka', 'Town', 'Queenstown-Lakes District', -44.7),
  place('Lincoln', 'Suburb', 'Auckland', -36.9),
  place('Lincoln', 'Town', 'Selwyn District', -43.6),
  place('Oxford', 'Town', 'South Waikato District', -38.1, true),
  place('Oxford', 'Locality', 'Waimakariri District', -43.3),
  place('Lake Hāwea', 'Locality', 'Queenstown-Lakes District', -44.6),
  place('Lake Hawea', 'Locality', 'Queenstown-Lakes District', -44.6, true),
  place('Aoraki/Mount Cook', 'Town', 'Mackenzie District', -43.7),
  place('Te Anau', 'Town', 'Southland District', -45.4),
  place('Dunedin', 'City', 'Dunedin City', -45.9),
]);
const names = (text: string) => search(text).map((found) => found.name);

test('accents, a missing letter or an unfinished word do not matter', () => {
  for (const text of ['Wānaka', 'wanaka', 'wanka', 'wan']) assert.deepEqual(names(text), ['Wānaka'], text);
  assert.deepEqual(names('mt cook'), ['Aoraki/Mount Cook']);
  assert.deepEqual(names('teanau'), ['Te Anau']);
  assert.deepEqual(names('dunedni'), ['Dunedin']);
});

test('towns come first, former names last', () => {
  assert.deepEqual(names('taupo'), ['Taupō', 'Taupō Bay']);
  assert.deepEqual(search('lincoln').map(placeText), ['ville, Selwyn', 'quartier, Auckland']);
  assert.deepEqual(search('oxford').map(placeText), ['Waimakariri', 'ancien nom, South Waikato']);
});

test('a place listed twice is shown once', () => {
  assert.deepEqual(names('hawea'), ['Lake Hāwea']);
});

test('a word too many does not hide the town', () => {
  assert.equal(names('dunedin city')[0], 'Dunedin');
  assert.deepEqual(names('zzzzzz'), []);
  assert.deepEqual(names('w'), []);
});

test('the district is not said twice', () => {
  assert.equal(placeText(place('Dunedin', 'City', 'Dunedin City')), 'ville');
  assert.equal(placeText(place('Un îlot', 'Island', 'Area Outside Territorial Authority')), 'île');
});
