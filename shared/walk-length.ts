import type { Opportunity } from './opportunity.ts';
import type { Tag } from './vocabulary.ts';

export const WALK_LENGTHS: ReadonlySet<Tag> = new Set<Tag>(['short-walk', 'day-walk', 'multi-day-walk']);

const DAY = 1440;
/** A stroll is short in distance and in time, as far as they are known: 4 km may take a day in the mountains. */
const SHORT_KM = 5;
const SHORT_MINUTES = { min: 90, max: 180 };
/** Beyond, a distance alone does not tell a day from several. */
const DAY_KM = 25;

/** The tag of a walk that lasts so long. Null when it cannot be told. */
export function walkLength(km: number | null, minutes: Opportunity['minutes']): Tag | null {
  const isNear = km === null || km < SHORT_KM;
  if (minutes) {
    if (minutes.min > DAY) return 'multi-day-walk';
    return isNear && minutes.min <= SHORT_MINUTES.min && minutes.max <= SHORT_MINUTES.max ? 'short-walk' : 'day-walk';
  }
  if (km === null || km > DAY_KM) return null;
  return isNear ? 'short-walk' : 'day-walk';
}
