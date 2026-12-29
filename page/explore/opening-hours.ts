import { addDays, dayOf, weekdayOf, type Slot } from './days.ts';

const WEEKDAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
const DAY = `(?:${WEEKDAYS.join('|')})`;
const RANK = String.raw`\[(?:-1|[1-5])(?:,(?:-1|[1-5]))*\]`;
const DAYS = `${DAY}(?:-${DAY}|${RANK})?`;
const TIME = String.raw`(?:[01]?\d|2[0-3]):[0-5]\d`;
const SPAN = String.raw`${TIME}(?:\+|\s*-\s*(?:${TIME}|24:00))`;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTH = `(?:${MONTHS.join('|')})`;
/** « Nov », « Dec 25 »; after a comma, « 26 » is in the same month. */
const DATE = String.raw`${MONTH}(?: \d{1,2}(?!:?\d))?`;
const DATES = String.raw`${DATE}(?:\s*-\s*${DATE})?`;
const SEASON = String.raw`${DATES}(?:\s*,\s*(?:${DATES}|\d{1,2}(?!:?\d)))*`;
const RULE = new RegExp(
  String.raw`^(?:(${SEASON})\s*:?\s*)?(?:(${DAYS}(?:\s*,\s*${DAYS})*)\s*)?(off|closed|${SPAN}(?:\s*,\s*${SPAN})*)$`,
);

/** Where a comma begins another rule. */
const MORE = new RegExp(String.raw`(?<=:\d\d|\+)\s*,\s*(?=${DAY})`);

interface Rule {
  includes: (day: string) => boolean;
  spans: { from: string; to: string | null }[];
  /** Adds its hours to those of the rule before, instead of replacing them. */
  isMore: boolean;
}

/** Gives the sessions that start on a day. */
export type Hours = (day: string) => Slot[];

/** Why it is closed: « closed "for works; until spring" ». */
export const withoutReasons = (text: string) => text.replace(/\b(off|closed)\s*"[^"]*"/g, '$1');

/**
 * Reads the common part of the OpenStreetMap `opening_hours` format: months and dates, days, ranks in the month, times.
 * Null for anything else (sunset, Easter, a text…): the text is then shown as it is, with a warning.
 */
export function readHours(text: string): Hours | null {
  if (text.trim() === '24/7') return (day) => [{ start: `${day}T00:00`, end: `${day}T23:59` }];
  const rules: Rule[] = [];
  for (const group of withoutReasons(text).split(';')) {
    let hasSeason = false;
    // « Mo-Fr 10:00-17:00, Sa 10:00-12:00 »: after hours, a comma and a day begin another rule.
    for (const [index, piece] of group.split(MORE).entries()) {
      const part = piece.trim();
      // Public holidays are not known here: a rule only for them is left out, the usual hours are shown.
      if (!part || /^PH(?!\s*,)/.test(part)) continue;
      const found = RULE.exec(part.replace(/^PH\s*,\s*|\s*,\s*PH\b/, ''));
      if (!found) return null;
      // « Nov-Apr 10:00-17:00, Sa 10:00-12:00 »: nobody knows whether Saturdays are for the whole year.
      if (hasSeason && !found[1]) return null;
      hasSeason = found[1] !== undefined;
      const [inSeason, onDay, spans] = [readSeason(found[1]), readDays(found[2]), readSpans(found[3]!)];
      rules.push({ includes: (day) => inSeason(day) && onDay(day), spans, isMore: index > 0 && spans.length > 0 });
    }
  }
  if (rules.length === 0) return null;
  return (day) => {
    const own = rules.filter((rule) => rule.includes(day));
    // As in the format: a later rule replaces an earlier one for the days it names.
    return own.slice(Math.max(0, own.findLastIndex((rule) => !rule.isMore))).flatMap(({ spans }) => spans).map(({ from, to }) => ({
      start: `${day}T${from}`,
      end: to && `${to <= from ? addDays(day, 1) : day}T${to}`,
    }));
  };
}

/** « Nov-Apr », « Dec 25,26 », « Dec 26-Jan 24 »: every year. */
function readSeason(text: string | undefined): Rule['includes'] {
  if (!text) return () => true;
  let month = '';
  const ranges = text.split(',').map((part) => {
    const [first, last = first] = part.split('-').map((date) => {
      const [, name, number] = /([A-Z][a-z]+)?\s*(\d+)?/.exec(date.trim())!;
      month = name ? String(MONTHS.indexOf(name) + 1).padStart(2, '0') : month;
      return { month, day: number?.padStart(2, '0') };
    });
    return { from: `${first!.month}-${first!.day ?? '01'}`, to: `${last!.month}-${last!.day ?? '31'}` };
  });
  return (day) => {
    const date = day.slice(5, 10);
    // Over the new year, one of the two is enough.
    return ranges.some(({ from, to }) => (from <= to ? date >= from && date <= to : date >= from || date <= to));
  };
}

function readSpans(text: string): Rule['spans'] {
  if (!/\d/.test(text)) return [];
  return text.split(',').map((span) => {
    const [from, to] = span.split(/[-+]/).map((time) => time.trim().padStart(5, '0'));
    return { from: from!, to: span.includes('+') ? null : to === '24:00' ? '23:59' : to! };
  });
}

function readDays(text: string | undefined): Rule['includes'] {
  if (!text) return () => true;
  // A comma inside brackets separates ranks, not days.
  const tests = text.split(/,(?![^[]*\])/).map((part) => {
    const [first, last] = part.trim().split('-').map((name) => WEEKDAYS.indexOf(name.trim().slice(0, 2)));
    const ranks = /\[(.+)\]/.exec(part)?.[1]?.split(',').map(Number);
    if (ranks) return (day: string) => weekdayOf(day) === first && ranks.some((rank) => isRank(day, rank));
    const length = last === undefined ? 0 : (last - first! + 7) % 7;
    return (day: string) => (weekdayOf(day) - first! + 7) % 7 <= length;
  });
  return (day) => tests.some((includes) => includes(day));
}

/** The nth of its weekday in the month; -1 for the last one. */
function isRank(day: string, rank: number): boolean {
  if (rank === -1) return addDays(day, 7).slice(5, 7) !== dayOf(day).slice(5, 7);
  return Math.ceil(Number(day.slice(8, 10)) / 7) === rank;
}
