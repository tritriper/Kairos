import type { Draft } from '../../shared/opportunity.ts';

/** What the site says about when an event happens. Days are `YYYY-MM-DD`. */
export interface Listing {
  start: string;
  /** Null for something that goes on without an end. */
  end: string | null;
  /** Next day it happens. */
  next: string;
  /** Free text: « 7.30pm », « From: 11:00 AM to 03:00 PM », « During opening hours ». */
  times: string | null;
  /** « Recurring weekly on Saturday ». Null for a single event, or for days that the site does not list. */
  frequency: string | null;
  isSingle: boolean;
}

interface Hours {
  from: string;
  to: string | null;
}

/** Days when something repeats. */
interface Rhythm {
  /** In OpenStreetMap `opening_hours` format. */
  osm: string;
  includes: (day: Date) => boolean;
}

const DAY_MS = 86_400_000;
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
/** Next days kept for something that repeats. The following ones come with the next reads. */
const MAX_SLOTS = 100;

/** The time rule of an event, never more precise than what the site says. */
export function readTime(listing: Listing): Pick<Draft, 'time' | 'confirmed' | 'closedUntil'> {
  const { start, end, next, frequency } = listing;
  const hours = parseHours(listing.times);
  const rhythm = parseRhythm(frequency);
  const dated = (days: string[]) => ({
    time: { kind: 'dated' as const, slots: days.map((day) => slotOn(day, hours)) },
  });

  if (end === null) {
    // Once a year, or a rhythm we cannot read: only the next day is sure.
    if (!rhythm) return dated([next]);
    return {
      time: { kind: 'recurring', hours: hours && `${rhythm.osm} ${hours.from}${hours.to ? `-${hours.to}` : '+'}` },
      closedUntil: start === next ? start : null,
    };
  }
  if (start === end) return dated([start]);

  const isNextDay = nextDay(start) === end;
  if (listing.isSingle && isNextDay) {
    // The site gives most evenings and talks the next day as their end. The end stays unknown without an hour.
    return hours ? dated([start]) : { time: { kind: 'dated', slots: [{ start, end: null }] } };
  }
  if (rhythm && (hours || rhythm.osm !== EVERY_DAY)) {
    const days = daysBetween(next > start ? next : start, end).filter((day) => rhythm.includes(new Date(day)));
    if (days.length > 0) return dated(days.slice(0, MAX_SLOTS));
  }
  // The first and the last day are always real ones.
  if (frequency === null && isNextDay) return dated([start, end]);
  // Some days of this period, but which ones is only written in the text.
  return { time: { kind: 'dated', slots: [{ start, end }] }, confirmed: rhythm?.osm === EVERY_DAY };
}

function slotOn(day: string, hours: Hours | null) {
  if (!hours) return { start: day, end: day };
  const { from, to } = hours;
  const lastDay = to !== null && to < from ? nextDay(day) : day;
  return { start: `${day}T${from}`, end: to && `${lastDay}T${to}` };
}

const HOUR = String.raw`(\d{1,2})(?:[.:](\d\d))?\s?([ap]m)`;
const HOURS = new RegExp(
  String.raw`^(?:from:?|starting:?|daily)?\s*${HOUR}(?:\s*(?:-|–|to)\s*${HOUR})?(?:\s+(?:daily|nightly|each \w+day))?$`,
  'i',
);

/** Reads a text that gives hours and nothing else; null for any other, which might say more. */
function parseHours(text: string | null): Hours | null {
  const found = HOURS.exec(text ?? '');
  if (!found) return null;
  const from = clock(found[1]!, found[2], found[3]!);
  const to = found[4] ? clock(found[4], found[5], found[6]!) : null;
  return { from, to };
}

function clock(hour: string, minute = '00', half: string): string {
  const hours = (Number(hour) % 12) + (half.toLowerCase() === 'pm' ? 12 : 0);
  return `${String(hours).padStart(2, '0')}:${minute}`;
}

const EVERY_DAY = 'Mo-Su';

function parseRhythm(frequency: string | null): Rhythm | null {
  if (frequency === 'Recurring daily') return { osm: EVERY_DAY, includes: () => true };
  if (frequency === 'Recurring every week day') {
    return { osm: 'Mo-Fr', includes: (day) => day.getUTCDay() % 6 !== 0 };
  }
  const weekly = /^Recurring weekly on (.+)$/.exec(frequency ?? '')?.[1]?.split(/,? and |, /).map(weekdayNumber);
  if (weekly?.every((weekday) => weekday >= 0)) {
    return { osm: weekly.map(osmDay).join(','), includes: (day) => weekly.includes(day.getUTCDay()) };
  }
  const monthly = /^Recurring monthly on the (?:([1-4])\w\w|last) (\w+)$/.exec(frequency ?? '');
  const weekday = weekdayNumber(monthly?.[2] ?? '');
  if (!monthly || weekday < 0) return null;
  const rank = monthly[1] ? Number(monthly[1]) : -1;
  return {
    osm: `${osmDay(weekday)}[${rank}]`,
    includes: (day) => {
      const isLast = new Date(day.getTime() + 7 * DAY_MS).getUTCMonth() !== day.getUTCMonth();
      return day.getUTCDay() === weekday && (rank === -1 ? isLast : Math.ceil(day.getUTCDate() / 7) === rank);
    },
  };
}

const weekdayNumber = (name: string) => WEEKDAYS.indexOf(name);
const osmDay = (weekday: number) => WEEKDAYS[weekday]!.slice(0, 2);

const nextDay = (day: string) => new Date(Date.parse(day) + DAY_MS).toISOString().slice(0, 10);

function daysBetween(start: string, end: string): string[] {
  const days = [];
  for (let day = start; day <= end; day = nextDay(day)) days.push(day);
  return days;
}
