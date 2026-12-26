const DAY_MS = 86_400_000;

/** Days are `YYYY-MM-DD`, times `YYYY-MM-DDTHH:MM`, in New Zealand time: they compare as text. */
export interface Slot {
  start: string;
  /** Null when nobody says when it ends. */
  end: string | null;
}

export interface Range {
  start: string;
  /** Included. */
  end: string;
}

export const dayOf = (time: string) => time.slice(0, 10);
export const hasHour = (time: string) => time.length > 10;
export const addDays = (day: string, count: number) =>
  new Date(Date.parse(day) + count * DAY_MS).toISOString().slice(0, 10);
export const daysBetween = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / DAY_MS;

/** 0 for Monday, 6 for Sunday. */
export const weekdayOf = (day: string) => (new Date(day).getUTCDay() + 6) % 7;

/** Minutes since midnight. */
export const minuteOf = (time: string) => Number(time.slice(11, 13)) * 60 + Number(time.slice(14, 16));

export const firstMinute = (time: string) => (hasHour(time) ? time : `${time}T00:00`);
export const lastMinute = (time: string) => (hasHour(time) ? time : `${time}T23:59`);

/** An unknown end counts as the end of the first day, as in `lastMoment` of the shared shape. */
export const lastMinuteOf = (slot: Slot) => lastMinute(slot.end ?? dayOf(slot.start));

/** Ends in the small hours of the next day: still the same evening. */
export function isNight({ start, end }: Slot): boolean {
  if (!end || !hasHour(start) || !hasHour(end)) return false;
  return daysBetween(dayOf(start), dayOf(end)) === 1 && end.slice(11) <= '08:00' && end.slice(11) < start.slice(11);
}

export const overlaps = (slot: Slot, range: Range) =>
  firstMinute(slot.start) <= range.end && lastMinuteOf(slot) >= range.start;

export function daysOf(range: Range): string[] {
  const days = [];
  for (let day = dayOf(range.start); day <= dayOf(range.end); day = addDays(day, 1)) days.push(day);
  return days;
}
