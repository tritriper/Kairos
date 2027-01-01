import { addDays, dayOf, daysBetween, firstMinute, lastMinute, weekdayOf, type Range } from './days.ts';

/** Read from the addresses kept from before the calendar, and « today » by default. They stay relative: « demain » read again tomorrow is another day. */
export const SHORTCUTS = {
  'aujourd-hui': 'Aujourd’hui',
  demain: 'Demain',
  'week-end': 'Week-end',
  semaine: '7 jours',
} as const;

export type Shortcut = keyof typeof SHORTCUTS;
/** What the person chose: a shortcut, or two days or times of their own. */
export type Moment = Shortcut | Dates;
/** Each a day, or a day and an hour. */
export interface Dates {
  from: string;
  to: string;
}

/** More than any trip, and few enough days to go through them one by one. */
export const MAX_DAYS = 366;

const SATURDAY = 5;
const FRIDAY_EVENING = 'T17:00';

const wholeDays = (from: string, to: string): Range => ({ start: `${from}T00:00`, end: `${to}T23:59` });

/** Turns the choice into a range. What is already past today is left out. */
export function rangeOf(moment: Moment, now: string): Range {
  const today = dayOf(now);
  if (typeof moment !== 'string') {
    const [start, end] = [firstMinute(moment.from), lastMinute(moment.to)];
    return { start: start < now && now <= end ? now : start, end };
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

/** The end comes after the start, and not too long after. */
export const isPossible = ({ from, to }: Dates) =>
  firstMinute(from) <= lastMinute(to) && daysBetween(dayOf(from), dayOf(to)) <= MAX_DAYS;

/** The dates and hours that a choice stands for, to start a finer one from. */
export function datesOf(moment: Moment, now: string): Dates {
  if (typeof moment !== 'string') return moment;
  const { start, end } = rangeOf(moment, now);
  return { from: start === now || start.endsWith('T00:00') ? dayOf(start) : start, to: dayOf(end) };
}

/** Two days touched in any order, with the hours already chosen. Today alone stays relative: read tomorrow, it is another day. */
export function momentOf(days: [string, string], inUse: Moment, now: string): Moment {
  const [from, to] = days.toSorted() as [string, string];
  // The Friday evening of « week-end » means nothing on another day.
  const { from: start, to: end } = inUse === 'week-end' ? { from, to } : datesOf(inUse, now);
  return withHours({ from, to }, [start.slice(11), end.slice(11)], now);
}

/** The same days with other hours, `HH:MM` or nothing. */
export function withHours(dates: Dates, [start, end]: [string, string], now: string): Moment {
  const [from, to] = [dayOf(dates.from), dayOf(dates.to)];
  if (!start && !end && from === to && from === dayOf(now)) return 'aujourd-hui';
  return { from: start ? `${from}T${start}` : from, to: end ? `${to}T${end}` : to };
}
