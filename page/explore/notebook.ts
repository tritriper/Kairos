import type { Opportunity } from '../../shared/opportunity.ts';
import type { InterestKey } from './interests.ts';

/** What a person keeps about one opportunity. */
export interface Entry {
  /** Kept here too, in case the site stops publishing it. */
  name: string;
  favourite: boolean;
  done: boolean;
  note: string;
  changedAt: string;
}

/** By identifier of the opportunity. */
export type Notebook = Record<string, Entry>;

/** Reads what was saved, and leaves out what is damaged. */
export function readNotebook(saved: unknown): Notebook {
  if (typeof saved !== 'object' || saved === null || Array.isArray(saved)) return {};
  const entries = Object.entries(saved as Record<string, Partial<Entry> | null>).flatMap(([id, entry]) =>
    typeof entry?.name === 'string'
      ? [[id, {
          name: entry.name,
          favourite: entry.favourite === true,
          done: entry.done === true,
          note: typeof entry.note === 'string' ? entry.note : '',
          changedAt: typeof entry.changedAt === 'string' ? entry.changedAt : new Date(0).toISOString(),
        }] as const]
      : [],
  );
  return Object.fromEntries(entries);
}

/** Changes an entry. One that keeps nothing any more is removed. */
export function write(
  notebook: Notebook,
  o: Pick<Opportunity, 'id' | 'name'>,
  part: Partial<Pick<Entry, 'favourite' | 'done' | 'note'>>,
): Notebook {
  const { [o.id]: old, ...others } = notebook;
  const entry = { favourite: false, done: false, note: '', ...old, ...part, name: o.name, changedAt: new Date().toISOString() };
  return entry.favourite || entry.done || entry.note.trim() ? { ...others, [o.id]: entry } : others;
}

/** What an opportunity is, in one word: its first tag, or its type. */
export const mainKey = (o: Pick<Opportunity, 'tags' | 'type'>): InterestKey => o.tags[0] ?? o.type;

/** The main tag of each favourite: what looks like them gets a little bonus. */
export function likedKeys(notebook: Notebook, all: Opportunity[]): Set<InterestKey> {
  return new Set(all.filter((o) => notebook[o.id]?.favourite).map(mainKey));
}
