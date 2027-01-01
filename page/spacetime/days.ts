import { addDays, dayOf, daysBetween, daysOf, isNight, lastMinuteOf, type Range } from '../explore/days.ts';
import { datesOf, type Moment } from '../explore/moment.ts';
import { sessionsOf, type Found } from '../explore/select.ts';

/** Beyond, a day would be too narrow to read or to touch. */
export const MAX_SHOWN = 31;
/** How many days one can slide to after today. */
const AHEAD = 60;

/** Something that only happens some days, over consecutive days. The same opportunity may come back several times. */
export interface Happening {
  found: Found;
  /** First and last days, both included. */
  from: string;
  to: string;
}

/** The days one can slide to: from today, and always more than the range. */
export function daysAround(range: Range, today: string): Range {
  const [first, last] = [dayOf(range.start), dayOf(range.end)];
  const far = later(addDays(today, AHEAD), addDays(last, MAX_SHOWN));
  return { start: `${earlier(first, today)}T00:00`, end: `${far}T23:59` };
}

/** When each thing happens. Inside the range, only what the list has: its hours count. Around it, any time of the day. */
export function happenings(inRange: Found[], around: Found[], range: Range, wide: Range): Happening[] {
  const days = new Map<string, { found: Found; days: Set<string> }>();
  const add = (found: Found, asked: Range, isWanted: (day: string) => boolean) => {
    const { id, closedUntil } = found.opportunity;
    const known = days.get(id) ?? { found, days: new Set() };
    days.set(id, known);
    for (const slot of sessionsOf(found.opportunity, asked)) {
      const first = dayOf(slot.start);
      const last = isNight(slot) ? first : dayOf(lastMinuteOf(slot));
      const from = later(first, dayOf(asked.start));
      // A night that is still going on belongs to the first day asked for.
      const to = earlier(later(last, from), dayOf(asked.end));
      for (const day of daysOf({ start: from, end: to })) {
        if (isWanted(day) && !(closedUntil && day < closedUntil)) known.days.add(day);
      }
    }
  };
  const [first, last] = [dayOf(range.start), dayOf(range.end)];
  for (const found of inRange) add(found, range, () => true);
  for (const found of around) add(found, wide, (day) => day < first || day > last);
  return [...days.values()].flatMap(({ found, days: known }) => runs([...known].toSorted()).map(([from, to]) => ({ found, from, to })));
}

const later = (a: string, b: string) => (a > b ? a : b);
const earlier = (a: string, b: string) => (a < b ? a : b);

/** Groups days that follow each other. */
function runs(days: string[]): [from: string, to: string][] {
  const found: [string, string][] = [];
  for (const day of days) {
    const last = found.at(-1);
    if (last && daysBetween(last[1], day) === 1) last[1] = day;
    else found.push([day, day]);
  }
  return found;
}

/** The same length and hours, from another day. Never before today. */
export function movedTo(day: string, moment: Moment, now: string): Moment {
  const today = dayOf(now);
  const start = later(day, today);
  const { from, to } = datesOf(moment, now);
  const length = daysBetween(dayOf(from), dayOf(to));
  // The Friday evening of « week-end » means nothing on another day.
  const hours = moment === 'week-end' ? ['', ''] : [from.slice(10), to.slice(10)];
  if (!hours[0] && !hours[1]) {
    if (start === today && length === 0) return 'aujourd-hui';
    if (start === today && length === 6) return 'semaine';
    if (start === addDays(today, 1) && length === 0) return 'demain';
  }
  return { from: start + hours[0], to: addDays(start, length) + hours[1] };
}

/** Seven whole days from the first one of the range. */
export function weekFrom(range: Range, now: string): Moment {
  const from = dayOf(range.start);
  return from === dayOf(now) ? 'semaine' : { from, to: addDays(from, 6) };
}
