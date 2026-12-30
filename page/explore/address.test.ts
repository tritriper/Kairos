import assert from 'node:assert/strict';
import { test } from 'node:test';
import { changeView, DEFAULT_RADIUS, readView, writeView, type View } from './address.ts';

const read = (text: string) => readView(new URLSearchParams(text));
const USUAL: View = { spot: 'here', radius: DEFAULT_RADIUS, moment: 'aujourd-hui', order: 'interest', display: 'list', onlyFavourites: false, panel: null };

test('an empty address means here, today', () => {
  assert.deepEqual(read(''), USUAL);
  assert.equal(writeView(USUAL).toString(), '');
});

test('everything chosen comes back from the address', () => {
  const views: View[] = [
    { ...USUAL, spot: 'country', moment: 'week-end', order: 'day' },
    { spot: { lat: -41.2865, lon: 174.7762, name: 'Wellington & co' }, radius: 60, moment: 'semaine', order: 'day', display: 'map', onlyFavourites: true, panel: 'interests' },
    { ...USUAL, spot: { lat: -43.95, lon: -176.55, name: 'Waitangi' }, moment: { from: '2030-02-13T14:00', to: '2030-02-13T18:00' } },
    { ...USUAL, moment: { from: '2030-02-08', to: '2030-02-14' }, panel: 'when' },
    { ...USUAL, panel: 'where' },
    { ...USUAL, display: 'horizon' },
    { ...USUAL, display: 'relief' },
  ];
  for (const view of views) assert.deepEqual(read(writeView(view).toString()), view);
});

test('another place or distance leaves the favourites, other dates or another view do not', () => {
  const favourites: View = { ...USUAL, display: 'map', onlyFavourites: true };
  assert.equal(changeView(favourites, { spot: 'country' }).onlyFavourites, false);
  assert.equal(changeView(favourites, { radius: 60 }).onlyFavourites, false);
  assert.equal(changeView(favourites, { moment: 'demain' }).onlyFavourites, true);
  assert.equal(changeView(favourites, { display: 'relief' }).onlyFavourites, true);
  assert.equal(changeView(USUAL, { onlyFavourites: true }).onlyFavourites, true);
});

test('a damaged address falls back to the usual view', () => {
  for (const text of ['lieu=ici&rayon=-3', 'rayon=abc&quand=hier', 'du=2030-02-14&au=2030-02-08', 'du=2030-13-40&au=2030-13-41', 'du=2030-02-08', 'du=2030-02-08&au=2033-02-08', 'panneau=autre', 'vue=autre']) {
    assert.deepEqual(read(text), USUAL, text);
  }
});
