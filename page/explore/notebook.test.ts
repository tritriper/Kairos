import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Opportunity } from '../../shared/opportunity.ts';
import { likedKeys, readNotebook, write } from './notebook.ts';

const lake = { id: 'example:lake', name: 'Lake walk', type: 'walk', tags: ['day-walk', 'beach'] } as unknown as Opportunity;
const museum = { id: 'example:museum', name: 'Museum', type: 'museum', tags: [] } as unknown as Opportunity;

test('a favourite, a mark and a note live side by side', () => {
  const notebook = write(write(write({}, lake, { favourite: true }), lake, { note: 'By bus' }), lake, { done: true });
  const { changedAt, ...entry } = notebook[lake.id]!;
  assert.deepEqual(entry, { name: 'Lake walk', favourite: true, done: true, note: 'By bus' });
  assert.ok(Date.parse(changedAt) > 0);
});

test('an entry that keeps nothing disappears', () => {
  assert.deepEqual(write(write({}, lake, { favourite: true }), lake, { favourite: false }), {});
  assert.deepEqual(write({}, lake, { note: '  ' }), {});
});

test('what was saved comes back, without what is damaged', () => {
  const notebook = write({}, lake, { note: 'By bus' });
  assert.deepEqual(readNotebook(JSON.parse(JSON.stringify(notebook))), notebook);
  assert.deepEqual(readNotebook({ ...notebook, 'example:broken': 12, 'example:none': null }), notebook);
  assert.deepEqual(readNotebook('nothing'), {});
});

test('favourites tell what is liked, by first tag or by type', () => {
  const notebook = write(write({}, lake, { favourite: true }), museum, { done: true });
  assert.deepEqual([...likedKeys(notebook, [lake, museum])], ['day-walk']);
  assert.deepEqual([...likedKeys(write(notebook, museum, { favourite: true }), [lake, museum])], ['day-walk', 'museum']);
});
