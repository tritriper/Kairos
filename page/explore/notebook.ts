import type { Entry, Notebook } from '../../shared/notebook.ts';
import type { Opportunity } from '../../shared/opportunity.ts';
import type { InterestKey } from './interests.ts';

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
          changedAt: new Date(Date.parse(entry.changedAt ?? '') || 0).toISOString(),
        }] as const]
      : [],
  );
  return Object.fromEntries(entries);
}

/** Changes an entry. The new one is later than the old one, even when the clock went back. */
export function write(
  notebook: Notebook,
  { id, name }: Pick<Opportunity, 'id' | 'name'>,
  part: Partial<Pick<Entry, 'favourite' | 'done' | 'note'>>,
): Notebook {
  const old = notebook[id];
  const changedAt = new Date(Math.max(Date.now(), old ? Date.parse(old.changedAt) + 1 : 0)).toISOString();
  return { ...notebook, [id]: { favourite: false, done: false, note: '', ...old, ...part, name, changedAt } };
}

/** What the « Carnet » shows, each entry once: done, or else favourite, or else with a note only. */
export function pages(notebook: Notebook): Record<'favourites' | 'done' | 'notes', [id: string, entry: Entry][]> {
  const all = Object.entries(notebook);
  return {
    favourites: all.filter(([, entry]) => entry.favourite && !entry.done),
    done: all.filter(([, entry]) => entry.done),
    notes: all.filter(([, entry]) => !entry.favourite && !entry.done && entry.note.trim()),
  };
}

/** What an opportunity is, in one word: its first tag, or its type. */
export const mainKey = (o: Pick<Opportunity, 'tags' | 'type'>): InterestKey => o.tags[0] ?? o.type;

/** The main tag of each favourite: what looks like them gets a little bonus. */
export function likedKeys(notebook: Notebook, all: Opportunity[]): Set<InterestKey> {
  return new Set(all.filter((o) => notebook[o.id]?.favourite).map(mainKey));
}
