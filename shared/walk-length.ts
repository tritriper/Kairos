import type { Opportunity } from './opportunity.ts';
import type { Tag } from './vocabulary.ts';

export const WALK_LENGTHS: ReadonlySet<Tag> = new Set<Tag>(['short-walk', 'day-walk', 'multi-day-walk']);

const DAY = 1440;
/** Longer than any daylight. */
const DAYLIGHT = 16 * 60;
/** A stroll is short in distance, when it is known, and in time: 4 km may take a day in the mountains. */
const SHORT_KM = 5;
const SHORT_MINUTES = { min: 90, max: 180 };
/** Beyond, a distance alone does not tell a day from several. */
const DAY_KM = 25;

/** The tag of a walk that lasts so long. Null when it cannot be told. */
export function walkLength(km: number | null, minutes: Opportunity['minutes']): Tag | null {
  if (!minutes) return km !== null && km >= SHORT_KM && km <= DAY_KM ? 'day-walk' : null;
  const { min, max } = minutes;
  // « 1 day » is a day on foot, « 1-2 days » may need a night.
  if (min > DAYLIGHT && max !== DAY) return 'multi-day-walk';
  const isNear = km === null || km < SHORT_KM;
  return isNear && min <= SHORT_MINUTES.min && max <= SHORT_MINUTES.max ? 'short-walk' : 'day-walk';
}
