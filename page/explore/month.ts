import { addDays, dayOf, weekdayOf } from './days.ts';

/** The first day of the month of a day. */
export const monthOf = (day: string) => `${day.slice(0, 7)}-01`;

/** The first day of another month, `count` months later. */
export function addMonths(month: string, count: number): string {
  const first = new Date(month);
  first.setUTCMonth(first.getUTCMonth() + count);
  return dayOf(first.toISOString());
}

/** The days of a month, after as many empty places as it needs to start on a Monday. */
export function cellsOf(month: string): (string | null)[] {
  const cells: (string | null)[] = Array.from({ length: weekdayOf(month) }, () => null);
  for (let day = month; monthOf(day) === month; day = addDays(day, 1)) cells.push(day);
  return cells;
}
