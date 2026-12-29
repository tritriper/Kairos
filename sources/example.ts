import type { Draft } from '../shared/opportunity.ts';
import { defineSource, type Source } from './source.ts';

/** An invented opportunity, for tests. */
export const exampleDraft = (key: string, changes: Partial<Draft> = {}): Draft => ({
  key,
  type: 'event',
  tags: ['concert'],
  name: `Concert inventé ${key}`,
  place: { name: 'Taupō', lat: -38.69, lon: 176.07, exact: true },
  time: { kind: 'always' },
  url: `https://example.org/${key}`,
  ...changes,
});

/** An invented source, for tests: gives whatever `read` yields. */
export const exampleSource = (changes: Partial<Source<Draft>> = {}): Source =>
  defineSource<Draft>({
    id: 'example',
    name: 'Site inventé',
    site: 'https://example.org',
    gives: 'Des concerts inventés.',
    status: 'automatic',
    terms: [],
    everyHours: 24,
    pauseMs: 0,
    validDays: 10,
    async *read() {
      yield exampleDraft('1');
      yield exampleDraft('2');
    },
    map: (draft) => draft,
    ...changes,
  });

/** The part of a source that asks for a token. */
export const exampleUnlock: NonNullable<Source['unlock']> = {
  url: 'https://example.org/signup',
  steps: ['Créer un compte.'],
  fields: [
    { name: 'user', label: 'Nom d’utilisateur', kind: 'text' },
    { name: 'token', label: 'Token', kind: 'password' },
  ],
};
