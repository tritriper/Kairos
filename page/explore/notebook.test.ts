import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Opportunity } from '../../shared/opportunity.ts';
import { entryOf, likedKeys, pages, readNotebook, write } from './notebook.ts';

const lake = { id: 'example:lake', name: 'Lake walk', type: 'walk', tags: ['day-walk', 'beach'] } as unknown as Opportunity;
const museum = { id: 'example:museum', name: 'Museum', type: 'museum', tags: [] } as unknown as Opportunity;
const all = [lake, museum];

test('a favourite, a mark and a note live side by side', () => {
  const notebook = write(write(write({}, lake, { favourite: true }, all), lake, { note: 'By bus' }, all), lake, { done: true }, all);
  const { changedAt, ...entry } = notebook[lake.id]!;
  assert.deepEqual(entry, { name: 'Lake walk', favourite: true, done: true, note: 'By bus' });
  assert.ok(Date.parse(changedAt) > 0);
});

test('each entry is in one place, one that keeps nothing in none', () => {
  let notebook = write(write({}, lake, { favourite: true }, all), museum, { note: 'Closed on Mondays' }, all);
  const shown = () => Object.fromEntries(Object.entries(pages(notebook, [lake])).map(([key, found]) => [key, found.map(({ id }) => id)]));
  assert.deepEqual(shown(), { favourites: [lake.id], done: [], notes: [museum.id] });
  notebook = write(write(notebook, lake, { done: true }, all), museum, { note: ' ' }, all);
  assert.deepEqual(shown(), { favourites: [], done: [lake.id], notes: [] });
  notebook = write(notebook, lake, { done: false, favourite: false }, all);
  assert.deepEqual(shown(), { favourites: [], done: [], notes: [] });
});

test('a change is always later than the one before, even when the clock goes back', () => {
  const ahead = { ...write({}, lake, { favourite: true }, all)[lake.id]!, changedAt: '2200-01-01T00:00:00.000Z' };
  assert.equal(write({ [lake.id]: ahead }, lake, { done: true }, all)[lake.id]!.changedAt, '2200-01-01T00:00:00.001Z');
});

test('what was saved comes back, without what is damaged', () => {
  const notebook = write({}, lake, { note: 'By bus' }, all);
  assert.deepEqual(readNotebook(JSON.parse(JSON.stringify(notebook))), notebook);
  assert.deepEqual(readNotebook({ ...notebook, 'example:broken': 12, 'example:none': null }), notebook);
  assert.equal(readNotebook({ 'example:lake': { name: 'Lake walk', changedAt: 'soon' } })[lake.id]!.changedAt, '1970-01-01T00:00:00.000Z');
  assert.deepEqual(readNotebook('nothing'), {});
});

test('favourites tell what is liked, by first tag or by type', () => {
  const notebook = write(write({}, lake, { favourite: true }, all), museum, { done: true }, all);
  assert.deepEqual([...likedKeys(notebook, [lake, museum])], ['day-walk']);
  assert.deepEqual([...likedKeys(write(notebook, museum, { favourite: true }, all), [lake, museum])], ['day-walk', 'museum']);
});

test('what was kept under another source of the same event is found, changed and shown once', () => {
  const twin = { ...lake, id: 'other:lake' };
  const idea = { ...lake, others: [twin] };
  let notebook = write(write({}, twin, { favourite: true, note: 'By bus' }, all), museum, { done: true }, all);
  assert.equal(entryOf(notebook, idea)!.note, 'By bus');
  assert.deepEqual([...likedKeys(notebook, [idea])], ['day-walk']);
  notebook = write(notebook, lake, { note: 'Bring water' }, all);
  assert.equal(entryOf(notebook, idea)!.note, 'Bring water\nBy bus');
  const { favourites } = pages(notebook, [idea]);
  assert.deepEqual(favourites.map(({ id }) => id), [lake.id]);
  // Turned off everywhere, or the other source would bring it back.
  notebook = write(notebook, idea, { favourite: false, note: '' }, all);
  assert.equal(entryOf(notebook, idea)!.favourite, false);
  assert.deepEqual(notebook[lake.id], notebook[twin.id]);
});

test('a favourite stays when one of the sources stops giving it, and shows once', () => {
  const twin = { ...lake, id: 'other:lake' };
  const notebook = write({}, { ...lake, others: [twin] }, { favourite: true }, all);
  for (const left of [[lake], [twin], []]) {
    const { favourites } = pages(notebook, left);
    assert.deepEqual([favourites.length, favourites[0]!.idea], [1, left[0]]);
  }
  // Taken off on the sheet that is left, it does not come back under the identifier of the source that has gone.
  assert.deepEqual(pages(write(notebook, twin, { favourite: false }, [twin]), [twin]).favourites, []);
});

test('when a sheet splits in two, each one goes its own way', () => {
  const twin = { ...lake, id: 'other:lake' };
  const together = { ...lake, others: [twin] };
  const notebook = write(write({}, together, { favourite: true, note: 'Book' }, [together]), twin, { favourite: false, note: '' }, [lake, twin]);
  assert.deepEqual([notebook[lake.id]!.favourite, notebook[lake.id]!.note, notebook[twin.id]!.favourite], [true, 'Book', false]);
});
