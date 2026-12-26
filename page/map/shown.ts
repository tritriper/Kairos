import type { Opportunity } from '../../shared/opportunity.ts';
import type { Range } from '../explore/days.ts';
import { lookUp, type Found, type Point, type Selection } from '../explore/select.ts';

/** One opportunity on the map, and what the list would say with its place or its title. */
export interface Shown {
  found: Found;
  /** `tomorrow`: too late today. `later`, `over`: only for the one opened from its page. */
  when: 'asked' | 'tomorrow' | 'later' | 'over';
}

/** The same opportunities as the list, best first, and the one opened from its page if it is not among them. */
export function shownOnMap(
  selection: Selection,
  asked: Opportunity | undefined,
  { center, range, now }: { center: Point | null; range: Range; now: string },
): Shown[] {
  const shown: Shown[] = [
    ...[...selection.dated, ...selection.always, ...selection.sleep].map((found) => ({ found, when: 'asked' as const })),
    ...selection.tomorrow.map((found) => ({ found, when: 'tomorrow' as const })),
  ];
  if (!asked || shown.some(({ found }) => found.opportunity.id === asked.id)) return shown;
  const { when, ...found } = lookUp(asked, center, range, now);
  return [{ found, when }, ...shown];
}
