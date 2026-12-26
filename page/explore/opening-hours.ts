import { addDays, dayOf, weekdayOf, type Slot } from './days.ts';

const WEEKDAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
const DAY = `(?:${WEEKDAYS.join('|')})`;
const RANK = String.raw`\[(?:-1|[1-5])(?:,(?:-1|[1-5]))*\]`;
const DAYS = `${DAY}(?:-${DAY}|${RANK})?`;
const TIME = String.raw`(?:[01]?\d|2[0-3]):[0-5]\d`;
const SPAN = String.raw`${TIME}(?:\+|\s*-\s*(?:${TIME}|24:00))`;
const RULE = new RegExp(String.raw`^(?:(${DAYS}(?:\s*,\s*${DAYS})*)\s*)?(off|closed|${SPAN}(?:\s*,\s*${SPAN})*)$`);

interface Rule {
  includes: (day: string) => boolean;
  spans: { from: string; to: string | null }[];
}

/** Gives the sessions that start on a day. */
export type Hours = (day: string) => Slot[];

/**
 * Reads the common part of the OpenStreetMap `opening_hours` format: days, ranks in the month, times.
 * Null for anything else (seasons, sunset…): the text is then shown as it is, with a warning.
 */
export function readHours(text: string): Hours | null {
  if (text.trim() === '24/7') return (day) => [{ start: `${day}T00:00`, end: `${day}T23:59` }];
  const rules: Rule[] = [];
  for (const part of text.split(';').map((p) => p.trim()).filter(Boolean)) {
    // Public holidays are not known here: a rule only for them is left out, the usual hours are shown.
    if (/^PH(?!\s*,)/.test(part)) continue;
    const found = RULE.exec(part.replace(/^PH\s*,\s*|\s*,\s*PH\b/, ''));
    if (!found) return null;
    rules.push({ includes: readDays(found[1]), spans: readSpans(found[2]!) });
  }
  if (rules.length === 0) return null;
  return (day) => {
    // As in the format: a later rule replaces an earlier one for the days it names.
    const rule = rules.findLast((r) => r.includes(day));
    return (rule?.spans ?? []).map(({ from, to }) => ({
      start: `${day}T${from}`,
      end: to && `${to <= from ? addDays(day, 1) : day}T${to}`,
    }));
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
