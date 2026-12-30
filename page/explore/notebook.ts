import type { Entry, Notebook } from '../../shared/notebook.ts';
import type { Opportunity } from '../../shared/opportunity.ts';
import { changeAfter, readChangedAt } from '../../shared/personal.ts';
import { byAnyId, idsOf, type Idea } from './ideas.ts';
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
          changedAt: readChangedAt(entry.changedAt),
        }] as const]
      : [],
  );
  return Object.fromEntries(entries);
}

type Kept = Pick<Idea, 'id' | 'name' | 'others'>;

/** The identifiers an idea was kept under. */
export const keptIds = (notebook: Notebook, idea: Kept) => idsOf(idea).filter((id) => notebook[id]);

/** What the person keeps about an idea, whichever of its sources it was kept under. */
export function entryOf(notebook: Notebook, idea: Kept): Entry | undefined {
  const [first, ...others] = keptIds(notebook, idea).map((id) => notebook[id]!);
  if (!first || others.length === 0) return first;
  const all = [first, ...others];
  return {
    name: idea.name,
    favourite: all.some((entry) => entry.favourite),
    done: all.some((entry) => entry.done),
    note: [...new Set(all.map((entry) => entry.note).filter((note) => note.trim()))].join('\n'),
    changedAt: all.map((entry) => entry.changedAt).reduce((a, b) => (a > b ? a : b)),
  };
}

/** `write` gives one name and one instant to all the identifiers of an idea: that is how one is known once its source has left. */
const mark = ({ name, changedAt }: Entry) => `${changedAt} ${name}`;

/**
 * Changes an entry under the identifier of every source: one of them may stop giving the idea, the others still find it.
 * The identifier of a source that has left follows, or its old copy would show again on its own. One that another
 * idea has does not: a sheet may split in two.
 */
export function write(notebook: Notebook, idea: Kept, part: Partial<Pick<Entry, 'favourite' | 'done' | 'note'>>, all: Idea[]): Notebook {
  const ideas = byAnyId(all);
  const old = entryOf(notebook, idea);
  const entry = { favourite: false, done: false, note: '', ...old, ...part, name: idea.name, changedAt: changeAfter(old) };
  const marks = new Set(keptIds(notebook, idea).map((id) => mark(notebook[id]!)));
  const left = Object.keys(notebook).filter((id) => !ideas.has(id) && marks.has(mark(notebook[id]!)));
  return { ...notebook, ...Object.fromEntries([...left, ...idsOf(idea)].map((id) => [id, entry])) };
}

export interface Page {
  id: string;
  entry: Entry;
  /** Missing when no source gives it any more. */
  idea?: Idea | undefined;
}

/** What the « Carnet » shows, each idea once: done, or else favourite, or else with a note only. */
export function pages(notebook: Notebook, all: Idea[]): Record<'favourites' | 'done' | 'notes', Page[]> {
  const ideas = byAnyId(all);
  const found = new Map<string, Page>();
  const shown = new Set<string>();
  const gone: Page[] = [];
  for (const [id, entry] of Object.entries(notebook)) {
    const idea = ideas.get(id);
    if (idea) {
      found.set(idea.id, { id: idea.id, entry: entryOf(notebook, idea)!, idea });
      shown.add(mark(entry));
    } else gone.push({ id, entry });
  }
  for (const page of gone) {
    if (shown.has(mark(page.entry))) continue;
    found.set(page.id, page);
    shown.add(mark(page.entry));
  }
  const each = [...found.values()];
  return {
    favourites: each.filter(({ entry }) => entry.favourite && !entry.done),
    done: each.filter(({ entry }) => entry.done),
    notes: each.filter(({ entry }) => !entry.favourite && !entry.done && entry.note.trim()),
  };
}

/** What an opportunity is, in one word: its first tag, or its type. */
export const mainKey = (o: Pick<Opportunity, 'tags' | 'type'>): InterestKey => o.tags[0] ?? o.type;

/** Everything with a star, done or not, that a source still gives. */
export const favouritesOf = (notebook: Notebook, all: Idea[]) => all.filter((idea) => entryOf(notebook, idea)?.favourite);

/** The main tag of each favourite: what looks like them gets a little bonus. */
export function likedKeys(notebook: Notebook, all: Idea[]): Set<InterestKey> {
  return new Set(favouritesOf(notebook, all).map(mainKey));
}
