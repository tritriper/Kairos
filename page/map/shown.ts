import type { Range } from '../explore/days.ts';
import type { Idea } from '../explore/ideas.ts';
import { lookUp, type Found, type Point, type Selection } from '../explore/select.ts';

/** One opportunity on the map, and what the list would say with its place or its title. */
export interface Shown {
  found: Found;
  /** `tomorrow`: too late today. `later`, `over`: only for the one opened from its page, and for the favourites. */
  when: 'asked' | 'tomorrow' | 'later' | 'over';
}

interface Seen {
  center: Point | null;
  range: Range;
  now: string;
}

/** The same opportunities as the list, best first, and those opened from their page or touched on the tilted map if they are not among them. */
export function shownOnMap(
  selection: Selection,
  asked: Idea[],
  seen: Seen,
): Shown[] {
  return withAsked([
    ...[...selection.dated, ...selection.always, ...selection.sleep].map((found) => ({ found, when: 'asked' as const })),
    ...selection.tomorrow.map((found) => ({ found, when: 'tomorrow' as const })),
  ], asked, seen);
}

/** The favourites, whatever their place, their dates and the interests: what is possible in the range first. */
export function favouritesOnMap(favourites: Idea[], asked: Idea[], seen: Seen): Shown[] {
  const shown = favourites.map((idea) => lookAt(idea, seen));
  const byWhen = (['asked', 'later', 'over'] as const).flatMap((when) => shown.filter((one) => one.when === when));
  return withAsked(byWhen, asked, seen);
}

function withAsked(shown: Shown[], asked: Idea[], seen: Seen): Shown[] {
  const missing = asked.filter(({ id }) => shown.every(({ found }) => found.opportunity.id !== id));
  return missing.length === 0 ? shown : [...missing.map((idea) => lookAt(idea, seen)), ...shown];
}

function lookAt(idea: Idea, { center, range, now }: Seen): Shown {
  const { when, ...found } = lookUp(idea, center, range, now);
  return { found, when };
}
