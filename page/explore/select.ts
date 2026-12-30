import type { Opportunity } from '../../shared/opportunity.ts';
import type { OpportunityType } from '../../shared/vocabulary.ts';
import {
  addDays, dayOf, daysBetween, daysOf, firstMinute, isNight, lastMinuteOf, minuteOf, overlaps, type Range, type Slot,
} from './days.ts';
import type { InterestKey } from './families.ts';
import type { Idea } from './ideas.ts';
import { hasWantedTag, isOn, mainAxis, NEUTRAL, type Axis, type Interests } from './interests.ts';
import { mainKey } from './notebook.ts';
import { readHours } from './opening-hours.ts';
import { sunTimes } from './sun.ts';

/** Light left at the end of a walk, for what goes slower than planned. */
const LIGHT_MARGIN = 60;
/** Light needed to call it one day of a walk over several days. */
const WALKING_DAY = 8 * 60;
const DAY = 1440;
/** Over a longer period, an event is less of a rare chance. */
const RARE_DAYS = 14;
/** Open at least this many days a week: as good as always there. */
const MOST_DAYS = 5;

/** Bonus of what looks like a favourite. */
const LIKED = 0.5;

export interface Point {
  lat: number;
  lon: number;
}

/** Where to look. Without a radius: the whole country, and no distance. */
export type Area = (Point & { radius: number }) | null;

/** An opportunity that can be done in the chosen place and range, with what ranked it. */
export interface Found {
  opportunity: Idea;
  km: number | null;
  /** The first session in the range, for what happens at given times. */
  slot: Slot | null;
  /** Other days with a session in the range. */
  otherDays: number;
  /** 2: only these dates. 1: some days, or a long period. 0: always there. */
  rarity: 0 | 1 | 2;
  /** What has to be checked before going. */
  doubts: Doubt[];
  axis: Axis | null;
  /** Has the same main tag as a favourite. */
  isLiked: boolean;
  points: number;
}

export type Doubt = 'date' | 'hours' | 'time' | 'duration' | 'too-long';

export interface Selection {
  /** Only some days: best first. */
  dated: Found[];
  /** There every day: walks, museums, beaches. */
  always: Found[];
  sleep: Found[];
  /** Walks that no longer fit today, but do tomorrow. */
  tomorrow: Found[];
  /** For each type around here in this range, how many, even when the type is off. 0: only for tomorrow. */
  counts: Map<OpportunityType, number>;
  /** How many are possible here, but have all their tags off in the interests. */
  hiddenByTags: number;
}

/** Keeps what is close enough, possible and wanted. Nothing else is left out. */
export function select(
  all: Idea[],
  { area, range, interests, liked, isToday }: {
    area: Area; range: Range; interests: Interests; liked: Set<InterestKey>; isToday: boolean;
  },
): Selection {
  const selection: Selection = { dated: [], always: [], sleep: [], tomorrow: [], counts: new Map(), hiddenByTags: 0 };
  const tomorrow = addDays(dayOf(range.start), 1);
  const nextRange = { start: `${tomorrow}T00:00`, end: `${tomorrow}T23:59` };
  for (const o of all) {
    const km = area && distance(area, o.place);
    if (area && km! > area.radius) continue;
    const now = possible(o, range);
    const later = !now && isToday && o.time.kind === 'daylight' ? possible(o, nextRange) : null;
    const match = now ?? later;
    if (!match) continue;
    if (!hasWantedTag(interests, o)) {
      if (now) selection.hiddenByTags += 1;
      continue;
    }
    selection.counts.set(o.type, (selection.counts.get(o.type) ?? 0) + (now ? 1 : 0));
    if (!isOn(interests, o.type)) continue;
    const axis = mainAxis(interests, o);
    const isLiked = liked.has(mainKey(o));
    const points = score(o, axis, match.rarity, area ? km! / area.radius : 0) + (isLiked ? LIKED : 0);
    const found = { opportunity: o, km, ...match, axis, isLiked, points };
    if (later) selection.tomorrow.push(found);
    else if (o.type === 'sleep') selection.sleep.push(found);
    else selection[match.rarity > 0 ? 'dated' : 'always'].push(found);
  }
  for (const list of [selection.dated, selection.always, selection.sleep, selection.tomorrow]) list.sort(byPoints);
  return selection;
}

/** How many can be done, without the walks left for tomorrow. */
export const countOf = ({ dated, always, sleep }: Selection) => dated.length + always.length + sleep.length;

/** How many could be done, but are turned off in the interests. */
export const hiddenOf = (selection: Selection) =>
  selection.hiddenByTags + [...selection.counts.values()].reduce((sum, count) => sum + count, 0) - countOf(selection);

/**
 * The first distance where something is, or the whole country (null), and how many.
 * Null when `found` has something, or would have without the interests: they are what to change then.
 */
export function widen(
  all: Idea[], asked: Parameters<typeof select>[1], found: Selection, radiuses: number[],
): { radius: number | null; count: number } | null {
  const { area } = asked;
  if (!area || countOf(found) > 0 || hiddenOf(found) > 0) return null;
  for (const radius of [...radiuses.filter((km) => km > area.radius), null]) {
    const count = countOf(select(all, { ...asked, area: radius === null ? null : { ...area, radius } }));
    if (count > 0) return { radius, count };
  }
  return null;
}

function byPoints(a: Found, b: Found): number {
  return b.points - a.points || compare(startOf(a), startOf(b)) || compare(a.opportunity.id, b.opportunity.id);
}

/** Day by day, best first within a day. */
export function byDay(range: Range): (a: Found, b: Found) => number {
  const day = (found: Found) => dayOf([startOf(found), range.start].reduce((a, b) => (a > b ? a : b)));
  return (a, b) => compare(day(a), day(b)) || byPoints(a, b);
}

const startOf = (found: Found) => (found.slot ? firstMinute(found.slot.start) : '');
const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** Points add up, so that one level on the radar is worth the same everywhere. */
function score(o: Opportunity, axis: Axis | null, rarity: number, remoteness: number): number {
  const rated = o.interest ? ((o.interest.level - 3) / 4) * (o.interest.basis === 'rated' ? 1 : 0.5) : 0;
  return (axis?.level ?? NEUTRAL) + rarity - remoteness + rated;
}

export type Match = Pick<Found, 'slot' | 'otherDays' | 'rarity' | 'doubts'>;

/** Null when it cannot be done in the range. What nobody knows is a doubt, never a reason to hide it. */
export function possible(o: Opportunity, asked: Range): Match | null {
  const opening = o.closedUntil && `${o.closedUntil}T00:00`;
  const range = opening && opening > asked.start ? { start: opening, end: asked.end } : asked;
  if (range.start > range.end) return null;
  const doubts: Doubt[] = o.confirmed ? [] : ['date'];
  const always: Match = { slot: null, otherDays: 0, rarity: 0, doubts };
  switch (o.time.kind) {
    case 'always':
      return always;
    case 'daylight': {
      if (!o.minutes) return hasLight(o, range, 1) ? { ...always, doubts: [...doubts, 'duration'] } : null;
      if (!hasLight(o, range, o.minutes.min)) return null;
      return hasLight(o, range, o.minutes.max) ? always : { ...always, doubts: [...doubts, 'too-long'] };
    }
    case 'recurring': {
      const hours = o.time.hours === null ? null : readHours(o.time.hours);
      if (!hours) return { ...always, doubts: [...doubts, 'hours'] };
      const sessions = summary(recurringSlots(hours, range));
      const week = daysOf({ start: dayOf(range.start), end: addDays(dayOf(range.start), 6) });
      const rarity = week.filter((day) => hours(day).length > 0).length >= MOST_DAYS ? 0 : 1;
      return sessions && { ...sessions, rarity, doubts };
    }
    case 'dated': {
      const sessions = summary(slotsIn(o.time.slots, range));
      return sessions && { ...sessions, rarity: rarityOf(o.time.slots), doubts };
    }
  }
}

/** Long or repeated over weeks: less of a rare chance. */
function rarityOf(slots: Slot[]): 1 | 2 {
  const first = slots.map((slot) => dayOf(slot.start)).reduce((a, b) => (a < b ? a : b));
  const last = slots.map((slot) => dayOf(lastMinuteOf(slot))).reduce((a, b) => (a > b ? a : b));
  return daysBetween(first, last) < RARE_DAYS ? 2 : 1;
}

/** For the page of one opportunity: when it can be done in the range, or else the next time, or else the last one. */
export function outlook(o: Opportunity, range: Range, now: string): Match & { when: 'asked' | 'later' | 'over' } {
  const asked = possible(o, range);
  if (asked) return { ...asked, when: 'asked' };
  const later = possible(o, { start: now, end: `${addDays(dayOf(now), 365)}T23:59` });
  if (later) return { ...later, when: 'later' };
  const doubts: Doubt[] = o.confirmed ? [] : ['date'];
  if (o.time.kind === 'daylight' && !o.minutes) doubts.push('duration');
  if (o.time.kind === 'recurring' && !(o.time.hours && readHours(o.time.hours))) doubts.push('hours');
  if (o.time.kind !== 'dated') return { slot: null, otherDays: 0, rarity: 0, doubts, when: 'later' };
  const slots = o.time.slots.toSorted((a, b) => compare(a.start, b.start));
  const next = slots.find((slot) => lastMinuteOf(slot) >= now);
  return { slot: next ?? slots.at(-1)!, otherDays: 0, rarity: rarityOf(slots), doubts, when: next ? 'later' : 'over' };
}

/** One opportunity whatever its dates and place, ready to show. */
export function lookUp(o: Opportunity, center: Point | null, range: Range, now: string): Found & Pick<ReturnType<typeof outlook>, 'when'> {
  const km = center && distance(center, o.place);
  return { opportunity: o, km, ...outlook(o, range, now), axis: null, isLiked: false, points: 0 };
}

/** Every session in the range, the first one first. None for what has no sessions, or whose hours nobody can read. */
export function sessionsOf({ time }: Opportunity, range: Range): Slot[] {
  if (time.kind === 'dated') return slotsIn(time.slots, range);
  const hours = time.kind === 'recurring' && time.hours !== null && readHours(time.hours);
  return hours ? recurringSlots(hours, range) : [];
}

/** From the day before: a night that began yesterday may still be going on. */
const recurringSlots = (hours: (day: string) => Slot[], range: Range) =>
  slotsIn([addDays(dayOf(range.start), -1), ...daysOf(range)].flatMap(hours), range);

function slotsIn(slots: Slot[], range: Range): Slot[] {
  // « Demain » starts at midnight, but nobody means the end of tonight's party.
  const isLastNight = (slot: Slot) => range.start.endsWith('T00:00') && isNight(slot) && slot.start < range.start;
  return slots
    .filter((slot) => overlaps(slot, range) && !isLastNight(slot))
    .toSorted((a, b) => compare(a.start, b.start));
}

function summary(slots: Slot[]): Pick<Found, 'slot' | 'otherDays'> | null {
  if (slots.length === 0) return null;
  return { slot: slots[0]!, otherDays: new Set(slots.map((slot) => dayOf(slot.start))).size - 1 };
}

/** Whether a walk of this length fits between sunrise and sunset, on one day or over several. */
function hasLight(o: Opportunity, range: Range, minutes: number): boolean {
  const light = daysOf(range).map((day) => {
    const { rise, set } = sunTimes(day, o.place.lat, o.place.lon);
    const from = day === dayOf(range.start) ? Math.max(rise, minuteOf(range.start)) : rise;
    const to = day === dayOf(range.end) ? Math.min(set - LIGHT_MARGIN, minuteOf(range.end)) : set - LIGHT_MARGIN;
    return { available: to - from, whole: set - LIGHT_MARGIN - rise };
  });
  if (minutes < DAY && light.some(({ available }) => available >= minutes)) return true;
  if (minutes <= WALKING_DAY) return false;
  // Too long for one day of light: a night on the way.
  const days = minutes < DAY ? 2 : Math.ceil(minutes / DAY);
  // In the south, no winter day is that long: from sunrise to sunset is then a whole day.
  return light.filter(({ available, whole }) => available >= Math.min(WALKING_DAY, whole)).length >= days;
}

/** In a straight line, in kilometres. */
export function distance(a: Point, b: Point): number {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lon - a.lon) * rad) / 2) ** 2;
  return 12_742 * Math.asin(Math.sqrt(h));
}
