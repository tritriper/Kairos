import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { SourceView } from '../shared/api.ts';
import { leftOut, toEnable } from './enable-all.ts';

const source = (id: string, part: Partial<SourceView> = {}) => ({ id, everyHours: 24, enabled: false, unlocked: true, ...part }) as SourceView;

test('« Tout activer » takes what can be fetched, never a site that must agree first', () => {
  const all = [
    source('ready'),
    source('already on', { enabled: true }),
    source('without its token', { unlocked: false }),
    source('a file', { everyHours: null }),
    source('must agree', { askFirst: 'Leur demander d’abord.' }),
    source('agreed, and turned on by hand', { askFirst: 'Leur demander d’abord.', enabled: true }),
  ];
  assert.deepEqual(toEnable(all).map(({ id }) => id), ['ready']);
  assert.deepEqual(leftOut(all).map(({ id }) => id), ['must agree']);
});
