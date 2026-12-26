import { addDays, dayOf, firstMinute, hasHour, weekdayOf, type Range } from './days.ts';

/** The shortcuts stay relative: « demain » read again tomorrow is another day. */
export const SHORTCUTS = {
  'aujourd-hui': 'Aujourd’hui',
  demain: 'Demain',
  'week-end': 'Week-end',
  semaine: '7 jours',
} as const;

export type Shortcut = keyof typeof SHORTCUTS;
/** What the person chose: a shortcut, or two days or times of their own. */
export type Moment = Shortcut | { from: string; to: string };

const SATURDAY = 5;
const FRIDAY_EVENING = 'T17:00';

const wholeDays = (from: string, to: string): Range => ({ start: `${from}T00:00`, end: `${to}T23:59` });

/** Turns the choice into a range. What is already past today is left out. */
export function rangeOf(moment: Moment, now: string): Range {
  const today = dayOf(now);
  if (typeof moment !== 'string') {
    return { start: firstMinute(moment.from), end: hasHour(moment.to) ? moment.to : `${moment.to}T23:59` };
  }
  switch (moment) {
    case 'aujourd-hui': return { start: now, end: `${today}T23:59` };
    case 'demain': return wholeDays(addDays(today, 1), addDays(today, 1));
    case 'semaine': return { start: now, end: `${addDays(today, 6)}T23:59` };
    case 'week-end': {
      const saturday = addDays(today, SATURDAY - weekdayOf(today));
      const friday = addDays(saturday, -1) + FRIDAY_EVENING;
      return { start: friday > now ? friday : now, end: `${addDays(saturday, 1)}T23:59` };
    }
  }
}
