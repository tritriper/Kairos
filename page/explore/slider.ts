import type { Span } from '../map/timed.ts';
import { addDays, dayOf } from './days.ts';
import { datesOf, MAX_DAYS, momentOf, type Moment } from './moment.ts';
import { dayParts } from './texts.ts';

/** Room at both ends of the line, for the handles. */
export const EDGE = 12;
/** How much of a handle answers to a finger, inside the period and outside. */
const [INSIDE, OUTSIDE] = [16, 24];
/** The widest day, in pixels, and how many days to keep in sight beside the period. */
const [WIDE, BESIDE] = [34, 3.5];
/** Two numbers closer than this would touch. */
const APART = 25;

/** The days in sight: the one at the left edge, and how wide each of them is, in pixels. */
export interface Sight {
  first: number;
  unit: number;
}

/** The days one can slide to, in days since today. */
export interface Limits {
  first: number;
  last: number;
}

export const toPixel = (at: number, { first, unit }: Sight) => EDGE + (at - first) * unit;
export const toDay = (x: number, { first, unit }: Sight) => first + (x - EDGE) / unit;

/** Keeps the period in sight with some days around it, and moves no more than needed. */
export function sightOf({ from, to }: Span, width: number, { first, last }: Limits, before?: Sight): Sight {
  const room = Math.max(1, width - 2 * EDGE);
  const unit = Math.min(WIDE, room / (to - from + BESIDE));
  const count = room / unit;
  const isSeen = before && Math.abs(before.unit - unit) < 0.5 && from >= before.first + 0.4 && to <= before.first + count - 0.4;
  const left = isSeen ? before.first : from - (count - (to - from)) / 2;
  return { first: clamp(left, first, Math.max(first, last - count)), unit };
}

export type Held = 'from' | 'to' | 'period' | 'days';

/** What a finger takes: an end of the period, the whole period, or the days beside it. */
export function heldAt(x: number, { from, to }: Span, sight: Sight): Held {
  const [left, right] = [toPixel(from, sight), toPixel(to, sight)];
  const inside = Math.min(INSIDE, (right - left) * 0.3);
  if (x > left - OUTSIDE && x < left + inside) return 'from';
  if (x > right - inside && x < right + OUTSIDE) return 'to';
  return x >= left && x <= right ? 'period' : 'days';
}

/** The period once what is held has moved by `by` days. At least one day, always within the limits. */
export function pulled({ from, to }: Span, held: Held, by: number, { first, last }: Limits): Span {
  switch (held) {
    case 'from': return { from: clamp(from + by, Math.max(first, to - MAX_DAYS), to - 1), to };
    case 'to': return { from, to: clamp(to + by, from + 1, Math.min(last, from + MAX_DAYS)) };
    case 'period': {
      const moved = clamp(from + by, first, last - (to - from));
      return { from: moved, to: moved + to - from };
    }
    case 'days': return { from, to };
  }
}

/** Whole days, as long as before when the whole period moved. */
export function settled({ from, to }: Span, held: Held): Span {
  const start = Math.round(from);
  return { from: start, to: held === 'period' ? start + Math.round(to - from) : Math.max(start + 1, Math.round(to)) };
}

/** Whole days that still have the moment that was touched, whichever way it rounds. */
export function settledAround(span: Span, at: number | null): Span {
  const near = settled(span, 'period');
  const by = at === null ? 0 : at < near.from ? Math.floor(span.from) - near.from : at >= near.to ? Math.ceil(span.from) - near.from : 0;
  return { from: near.from + by, to: near.to + by };
}

/** What the address becomes once the days have slid: the hours stay, except the Friday evening of « week-end » on another day. */
export function slidMoment(to: Span, chosen: Span, moment: Moment, now: string): Moment {
  const today = dayOf(now);
  const dates = datesOf(moment, now);
  const isStartKept = moment !== 'week-end' || to.from === chosen.from;
  return momentOf([addDays(today, to.from), addDays(today, to.to - 1)], [isStartKept ? dates.from.slice(11) : '', dates.to.slice(11)], now);
}

/** The days written over the line. The name of the month takes the place of the weekday on the first one that is seen. */
export function labelsOf(sight: Sight, width: number, { first, last }: Limits, today: string) {
  const step = Math.ceil(APART / sight.unit);
  const labels: { day: number; x: number; above: string; number: string }[] = [];
  let said = '';
  for (let day = Math.max(first, Math.floor(sight.first) - 1); day < last && toPixel(day, sight) < width; day += 1) {
    if ((day - first) % step !== 0) continue;
    const x = toPixel(day + 0.5, sight);
    const { weekday, number, month } = dayParts(addDays(today, day));
    const isNew = month !== said && x > 8;
    if (isNew) said = month;
    labels.push({ day, x, above: isNew ? month : weekday[0]!.toUpperCase(), number });
  }
  return labels;
}

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
