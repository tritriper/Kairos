import { addDays, dayOf, daysBetween, hasHour, lastMinuteOf, minuteOf, weekdayOf, type Range } from '../explore/days.ts';
import { datesOf, type Moment } from '../explore/moment.ts';
import { sessionsOf, type Found } from '../explore/select.ts';
import { dayParts } from '../explore/texts.ts';
import type { Happening } from '../spacetime/days.ts';

const MINUTES = 1440;
/** The longest that a show or a meeting lasts, in days. */
const EVENING = 0.25;
/** Up to this many days, the hours have room. */
const NEAR = 2.6;

/** A moment as a number of days since today began: 1.5 is noon tomorrow. */
export const numberOf = (time: string, today: string) => daysBetween(today, dayOf(time)) + (hasHour(time) ? minuteOf(time) / MINUTES : 0);

/** What the height of the tilted map covers, from the ground to the top of the screen, in days since today began. */
export interface Span {
  from: number;
  to: number;
}

/** The whole days of a range. */
export const daysIn = ({ start, end }: Range, today: string): Span => ({ from: daysBetween(today, dayOf(start)), to: daysBetween(today, dayOf(end)) + 1 });

/** Whole days, or days being slid, with the hours that were chosen for the first and the last one. What is past today is left out. */
export function exactSpan({ from, to }: Span, moment: Moment, now: string): Span {
  const today = dayOf(now);
  const dates = datesOf(moment, now);
  const start = hasHour(dates.from) ? from + minuteOf(dates.from) / MINUTES : from;
  // The last minute is part of it.
  const asked = hasHour(dates.to) ? to - 1 + (minuteOf(dates.to) + 1) / MINUTES : to;
  // Pulled down to one day, an end before the start is left out, as in `momentOf`.
  const end = asked > start ? asked : to;
  const present = numberOf(now, today);
  return { from: start < present && present < end ? present : start, to: end };
}

const hoursOf = (at: number) => at - Math.floor(at);

export const isNear = ({ from, to }: Span) => to - from <= NEAR;

/** One thing at its time, in days since today began. */
export interface Timed {
  found: Found;
  from: number;
  /** When it ends; the end of the day when nobody says. */
  to: number;
  /** Over several days in a row. */
  isLong: boolean;
  isHourKnown: boolean;
}

/** Puts each thing at its hours, when its site gives them. Over several days: each evening apart, or one bar for what stays open. */
export function timedOf({ found, from, to }: Happening, today: string): Timed[] {
  const slots = sessionsOf(found.opportunity, { start: `${from}T00:00`, end: `${to}T23:59` });
  const times = slots.map((slot) => ({
    found, from: numberOf(slot.start, today), to: numberOf(lastMinuteOf(slot), today), isLong: false,
    isHourKnown: hasHour(slot.start) && (from === to || !slot.end || numberOf(slot.end, today) - numberOf(slot.start, today) <= EVENING),
  }));
  // A night that began the day before is still going on.
  const first = daysBetween(today, from);
  const areApart = times.length > 0 && times.every((one) => one.isHourKnown && one.from >= first);
  if (areApart) return from === to ? times.slice(0, 1) : times;
  return [{ found, from: first, to: daysBetween(today, to) + 1, isLong: from !== to, isHourKnown: false }];
}

export const isDuring = (one: Timed, { from, to }: Span) => one.to > from && one.from < to;

/** Where a moment stands between the ground, 0, and the top, 1. */
export const heightOf = (at: number, { from, to }: Span) => Math.max(0, Math.min(1, (at - from) / (to - from)));

/** What is written along the scale of the time: the days, and some hours when they have room. */
export function ticksOf(span: Span, today: string): { at: number; text: string; isStrong: boolean }[] {
  const step = isNear(span) ? 0.25 : 1;
  const ticks = [];
  // The ground has its own text.
  for (let at = Math.floor(span.from / step) * step + step; at < span.to; at += step) {
    if (at - span.from < step * 0.3) continue;
    const isDay = Number.isInteger(at);
    const day = addDays(today, Math.floor(at));
    ticks.push({ at, text: isDay ? shortDay(day) : `${hoursOf(at) * 24} h`, isStrong: isDay && (step < 1 || weekdayOf(day) >= 5) });
  }
  return ticks;
}

/** « sam. 14 ». */
export function shortDay(day: string): string {
  const { weekday, number } = dayParts(day);
  return `${weekday} ${number}`;
}

/** When, beside a name: no more than what the span leaves open. */
export function whenText({ from, isLong, isHourKnown }: Timed, span: Span, today: string): string {
  if (isLong) return '';
  const day = addDays(today, Math.floor(from));
  const isOneDay = Math.floor(span.from) === Math.ceil(span.to) - 1;
  const minutes = Math.round(hoursOf(from) * MINUTES);
  const hour = isHourKnown ? `${Math.floor(minutes / 60)} h${minutes % 60 ? ` ${String(minutes % 60).padStart(2, '0')}` : ''}` : 'heure ?';
  if (isOneDay) return hour;
  const name = span.to - span.from <= 7 ? dayParts(day).weekday : shortDay(day);
  return isNear(span) ? `${name} ${hour}` : name;
}
