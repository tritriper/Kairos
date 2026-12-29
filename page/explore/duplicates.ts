import type { Opportunity } from '../../shared/opportunity.ts';
import { simplify } from '../../shared/place-name.ts';
import { addDays, dayOf, daysOf, hasHour, lastMinuteOf, minuteOf, type Range, type Slot } from './days.ts';
import { readHours } from './opening-hours.ts';
import { distance } from './select.ts';

/** `maybe` is never merged: a missing event is worse than one shown twice. */
export type Verdict = 'same' | 'maybe' | 'different';

/** Say nothing about which event it is. */
export const EMPTY = new Set('the a an and of in at on by with for to from nz new zealand aotearoa presents presented'.split(' '));
/** One site adds them, another does not. */
const OPTIONAL = new Set('festival fest music live tour concert evening annual event events uk'.split(' '));
/** Between two races of one day: the same one, with or without its longest distance. */
const RACE_WORDS = new Set('half marathon ultramarathon ultra trail run running walk race obstacle'.split(' '));
/** Shared by many events: alone, they prove nothing. When only one name has them, it may be another event. */
const COMMON = new Set(
  `market markets farmers day night summer show race races run walk trail party open food wine beer park beach community club
   half women womens men mens christmas xmas carols santa parade easter anzac dawn service waitangi matariki halloween
   year years eve fireworks candlelight egg hunt civic celebration celebrations pub trivia karaoke mic
   library kids junior mini after family class session workshop arts art exhibition film quiz bingo dance jazz comedy opening society association`
    .split(/\s+/),
);
/** Says where, not what. */
export const REGIONS = new Set(
  `northland auckland waikato coromandel bay plenty gisborne hawkes taranaki manawatu whanganui wairarapa wellington kapiti tasman
   nelson marlborough coast canterbury otago southland fiordland catlins north south east west northern southern eastern western central upper lower island district`
    .split(/\s+/),
);
const SHOW = 'agricultural-show';
const SHOW_NAMES = /\ba( and)? p\b|\bagricultural( and)?( pastoral)?( and)?( horticultural| industrial)?\b/;
/** What may follow in the name of the show itself. Anything else is held there, or beside it. */
const SHOW_ENDS = new Set('show association society inc annual'.split(' '));
/** Kinds of venues: they do not tell one from another. */
const VENUES = new Set('hall park street road church house centre center theatre club library school stadium grounds showgrounds reserve'.split(' '));

/** Positions of one same place differ by this much from one site to another. */
const SAME_PLACE_KM = 0.3;
const FAR_KM = 2;
/** When one of the positions is only that of the town. */
const FAR_FROM_TOWN_KM = 25;
const SAME_TOWN_KM = 10;
/** No two places farther than that in latitude are within 25 km. */
const FAR_LATITUDE = 0.23;
const MAX_HOUR_GAP = 90;
const ENOUGH_DAYS = 0.6;
const ENOUGH_WORDS = 0.6;
/** To compare two weekly rhythms: any eight weeks do. */
const SOME_WEEKS: Range = { start: '2030-01-07', end: '2030-03-03' };

/** What the comparison needs from an opportunity, worked out once. */
export interface Trace {
  opportunity: Opportunity;
  words: string[];
  /** The part of the name before « : », « – »… */
  head: string;
  placeWords: Set<string>;
  /** Name of the venue, when the place says more than the town. */
  venue: string | null;
  /** What tells this venue from another one. */
  venueWords: string[];
  /** The name is that of an agricultural show, not of something held at one. */
  isShow: boolean;
  links: string[];
  /** First and last day. Null for a rhythm without dates. */
  span: Range | null;
  /** Sessions in a range. */
  sessions: (range: Range) => Slot[];
}

/** Null for what cannot be compared: always there, or without known days. */
export function trace(o: Opportunity): Trace | null {
  const time = readTime(o.time);
  if (!time) return null;
  const [venue, ...town] = o.place.name.split(',');
  const words = wordsOf(o.name);
  const placeWords = new Set(simplify(o.place.name).split(' '));
  const show = words.indexOf(SHOW);
  return {
    opportunity: o,
    words,
    head: wordsOf(o.name.split(/:|\||\s[-–—]\s/)[0]!).join(' '),
    placeWords,
    venue: town.length > 0 ? simplify(venue!) : null,
    venueWords: town.length > 0 ? tellingWords(venue!, simplify(town.join(' ')).split(' ')) : [],
    isShow: show >= 0 && !/\b(at|during)\b/i.test(o.name) && !words.slice(0, show).some((word) => COMMON.has(word))
      && words.slice(show + 1).every((word) => SHOW_ENDS.has(word) || placeWords.has(word)),
    links: [o.source.url, o.officialUrl].flatMap((url) => (url ? [linkOf(url)] : [])),
    ...time,
  };
}

function readTime(time: Opportunity['time']): Pick<Trace, 'span' | 'sessions'> | null {
  if (time.kind === 'dated') {
    const { slots } = time;
    const start = slots.map((s) => dayOf(s.start)).reduce((a, b) => (a < b ? a : b));
    const end = slots.map((s) => dayOf(lastMinuteOf(s))).reduce((a, b) => (a > b ? a : b));
    return { span: { start, end }, sessions: () => slots };
  }
  const hours = time.kind === 'recurring' && time.hours !== null && readHours(time.hours);
  return hours ? { span: null, sessions: (range) => daysOf(range).flatMap(hours) } : null;
}

const tellingWords = (venue: string, townWords: string[]) =>
  simplify(venue).split(' ').filter((word) => !EMPTY.has(word) && !VENUES.has(word) && !townWords.includes(word));

function wordsOf(name: string): string[] {
  const simple = simplify(name).replace(SHOW_NAMES, SHOW);
  const words = simple.split(' ').filter((word) => word && !EMPTY.has(word) && !/^20\d\d$/.test(word));
  // « 2030 », « The » or « ★★ »: all there is to go by.
  return [...new Set(words.length > 0 ? words : [name.trim().toLowerCase()])];
}

/** The same page, whatever the site adds to its address. */
export function linkOf(url: string): string {
  const { host, pathname, searchParams, hash } = new URL(url);
  const kept = [...searchParams].filter(([name]) => !name.startsWith('utm_')).map((pair) => pair.join('='));
  return `${host.replace(/^www\./, '')}${pathname.replace(/\/$/, '')}?${kept.toSorted().join('&')}${hash}`.toLowerCase();
}

/** Whether two opportunities of different sources are one event. `isOwnLink` says whether a link is of one event only. */
export function compare(a: Trace, b: Trace, isOwnLink: (link: string) => boolean = () => true): Verdict {
  if (a.opportunity.source.id === b.opportunity.source.id || !mayMeet(a, b)) return 'different';
  const [placeA, placeB] = [a.opportunity.place, b.opportunity.place];
  const areExact = placeA.exact && placeB.exact;
  const km = distance(placeA, placeB);
  if (km > (areExact ? FAR_KM : FAR_FROM_TOWN_KM)) return 'different';
  const names = compareNames(a, b);
  const hasSameLink = a.links.some((link) => b.links.includes(link) && isOwnLink(link));
  if (!hasSameLink && !names.areClose) return 'different';
  if (isClubRun(a) !== isClubRun(b) && !names.areIdentical && !hasSameLink) return 'different';
  const days = compareDays(a, b);
  if (!days) return 'different';
  if (days.share < ENOUGH_DAYS || days.hourGap > MAX_HOUR_GAP) return names.areClose && days.hourGap <= MAX_HOUR_GAP ? 'maybe' : 'different';

  if (names.areShows && km <= SAME_TOWN_KM) return 'same';
  const isNear = areExact || (km <= SAME_TOWN_KM && !haveOtherVenues(a, b));
  if (!isNear) return 'maybe';
  if (hasSameLink && names.hasSponsor) return 'same';
  // Two bars may be neighbours, and two villages have a « Community Hall ».
  const isSamePlace = (areExact ? km <= SAME_PLACE_KM : a.venue === b.venue && a.venue !== null && km <= FAR_KM)
    && !haveOtherVenues(a, b);
  if (areExact && !isSamePlace) return 'maybe';
  if (names.isNested && (names.distinctive > 0 || (names.areIdentical && (names.isLocal || isSamePlace)))) return 'same';
  if (isSamePlace && days.share === 1 && (a.head === b.words.join(' ') || b.head === a.words.join(' '))) return 'same';
  return hasSameLink || names.distinctive > 0 || days.share === 1 ? 'maybe' : 'different';
}

/** « Oamaru Run Club » is never « Wine Run - Oamaru » nor « Bike Festival Oamaru », even on a day they share. */
const isClubRun = ({ opportunity }: Trace) => opportunity.tags.includes('social-run');

/** Cheap: most pairs stop here. */
const mayMeet = (a: Trace, b: Trace) =>
  Math.abs(a.opportunity.place.lat - b.opportunity.place.lat) < FAR_LATITUDE
  && (!a.span || !b.span || (a.span.start <= b.span.end && b.span.start <= a.span.end));

/** Two venues are named, and they are not the same one. */
function haveOtherVenues(a: Trace, b: Trace): boolean {
  if (a.venue === null || b.venue === null || a.venue === b.venue) return false;
  // « Band Rotunda, Queens Park, Oamaru » is in « Queens Park, Oamaru ».
  return !a.venueWords.some((word) => b.placeWords.has(word)) && !b.venueWords.some((word) => a.placeWords.has(word));
}

function compareNames(a: Trace, b: Trace) {
  const isLocal = (word: string) => a.placeWords.has(word) && b.placeWords.has(word);
  const shared = a.words.filter((word) => b.words.some((other) => isSameWord(word, other)));
  const leftA = a.words.filter((word) => !shared.includes(word) && !isLocal(word));
  const leftB = b.words.filter((word) => !isLocal(word) && !a.words.some((other) => isSameWord(word, other)));
  const left = [...leftA, ...leftB];
  const areRaces = [a, b].every(({ opportunity }) => opportunity.type === 'race');
  const isOptional = (word: string) => OPTIONAL.has(word) || (areRaces && RACE_WORDS.has(word)
    // « Pukeko Marathon » is neither « Pukeko Half Marathon » nor « Pukeko Ultra Marathon ».
    && !(['half', 'ultra'].includes(word) && shared.includes('marathon')));
  const isDistinctive = (word: string) => ![OPTIONAL, COMMON, REGIONS].some((words) => words.has(word)) && !isLocal(word) && !/^\d+$/.test(word);
  const weigh = (words: string[]) => words.reduce((sum, word) => sum + (isDistinctive(word) ? 1 : 0.3), 0);
  // « Pukeko 100 » is also written « Pukeko100 ».
  const areIdentical = a.words.length === b.words.length && shared.length === a.words.length || a.words.join('') === b.words.join('');
  /** A town has one such show a year, named after the town, the district or the society. */
  const areShows = a.isShow && b.isShow;
  const distinctive = areIdentical ? a.words : shared;
  return {
    distinctive: distinctive.filter(isDistinctive).length,
    isLocal: distinctive.some((word) => isLocal(word) || REGIONS.has(word)),
    areIdentical,
    /** One name says a little more than the other, and nothing that points to something else. */
    isNested: areIdentical || ((leftA.length === 0 || leftB.length === 0) && left.every(isOptional)),
    /** One name is the other with something in front, such as a sponsor. What comes after may be another event. */
    hasSponsor: distinctive.some(isDistinctive) && !left.some((word) => COMMON.has(word) || /^\d+$/.test(word)) && isEndOf(a.words, b.words, (word) => OPTIONAL.has(word) || isLocal(word)),
    areShows,
    areClose: areIdentical || areShows || weigh(shared) / Math.min(weigh(a.words), weigh(b.words)) >= ENOUGH_WORDS,
  };
}

/** Whether one name ends with the whole of the other. */
function isEndOf(a: string[], b: string[], isLeftOut: (word: string) => boolean): boolean {
  const [short, long] = [a, b].map((words) => words.filter((word) => !isLeftOut(word))).toSorted((x, y) => x.length - y.length);
  return short!.every((word, index) => isSameWord(word, long![long!.length - short!.length + index]!));
}

/** The same word, or its plural. */
export const isSameWord = (a: string, b: string) => a === b || `${a}s` === b || `${b}s` === a;

/** What two sheets of one event say differently about the time. */
export function timeConflict(one: Opportunity, other: Opportunity): 'days' | 'hours' | null {
  const [a, b] = [trace(one), trace(other)];
  const days = a && b && compareDays(a, b);
  if (!days) return null;
  return days.share < 1 ? 'days' : days.hasOtherHours ? 'hours' : null;
}

/** Share of the days they have in common, and the smallest gap in minutes between two starts of one day. */
function compareDays(a: Trace, b: Trace): { share: number; hourGap: number; hasOtherHours: boolean } | null {
  // A rhythm is compared over the dates of the other one.
  const range = a.span && b.span ? null : (a.span ?? b.span ?? SOME_WEEKS);
  const [sessionsA, sessionsB] = [a.sessions(range ?? a.span!), b.sessions(range ?? b.span!)];
  const [daysA, daysB] = [daysIn(sessionsA), daysIn(sessionsB)];
  const common = [...daysA].filter((day) => daysB.has(day));
  if (common.length === 0) return null;
  // Only the month is known: any day in it agrees.
  const isWithin = (vague: Trace, sure: Trace, size: number) => !vague.opportunity.confirmed && sure.opportunity.confirmed && size === common.length;
  const share = isWithin(a, b, daysB.size) || isWithin(b, a, daysA.size) ? 1 : common.length / Math.max(daysA.size, daysB.size);
  const startsB = Map.groupBy(startsIn(sessionsB), ({ day }) => day);
  // For each start, the closest one of the same day on the other side.
  const gaps = startsIn(sessionsA).flatMap(({ day, minute }) => {
    const others = startsB.get(day);
    return others ? [Math.min(...others.map((other) => Math.abs(other.minute - minute)))] : [];
  });
  return { share, hourGap: gaps.length > 0 ? Math.min(...gaps) : 0, hasOtherHours: gaps.some((gap) => gap > 0) };
}

/** The small hours belong to the evening before. */
const daysIn = (slots: Slot[]) =>
  new Set(slots.flatMap(({ start, end }) => {
    const last = end ?? start;
    const isNight = hasHour(last) && last.slice(11) <= '08:00' && dayOf(last) > dayOf(start);
    return daysOf({ start, end: isNight ? addDays(dayOf(last), -1) : last });
  }));

const startsIn = (slots: Slot[]) =>
  slots.filter(({ start }) => hasHour(start)).map(({ start }) => ({ day: dayOf(start), minute: minuteOf(start) }));
