/** How a walk comes back to its start. Null when the site does not say. */
export type Route = 'loop' | 'return' | 'one-way' | null;

export interface WalkTime {
  minutes: { min: number; max: number };
  /** Why the range is not simply the time announced, in French. */
  note: string | null;
}

const DAY = 1440;
/** Expected pace on the flat. Only a safeguard, never a value that is shown. */
const KM_PER_HOUR = 4;
const NUMBER = String.raw`(\d+(?:\.\d+)?)`;
const DAYS = new RegExp(`^${NUMBER}(?: - ${NUMBER})? days?$`);
/** « 45 min », « 3 hr », « 2 hr 30 min », « 2 - 3 hr », « 1 hr 30 min - 2 hr », « 5 - 7 hr 30 min ». */
const SPAN = new RegExp(String.raw`^(?:${NUMBER}(?: (hr|min)(?: (\d+) min)?)? - )?${NUMBER} (hr|min)(?: (\d+) min)?$`);

/** Reads « 3 hr one way », « 2-3 days », « 30 min | 1 hr »… as the time of the whole walk. Null for anything less clear. */
export function readWalkTime(text: string, route: Route, km: number | null): WalkTime | null {
  const parts = text.split('|').map((part) => readPart(part, route, km));
  if (parts.some((part) => part === null)) return null;
  const known = parts as WalkTime[];
  return {
    minutes: {
      min: Math.min(...known.map(({ minutes }) => minutes.min)),
      max: Math.max(...known.map(({ minutes }) => minutes.max)),
    },
    note: known.length > 1 ? 'Plusieurs parcours, du plus court au plus long' : known[0]!.note,
  };
}

function readPart(part: string, route: Route, km: number | null): WalkTime | null {
  const simple = part
    .toLowerCase()
    .replace(/[–—-]|\bto\b/g, ' - ')
    .replace(/\b(hrs|hours?)\b/g, 'hr')
    .replace(/\b(mins|minutes)\b/g, 'min')
    .replace(/\s+/g, ' ')
    .trim();
  const [, time = '', way] = /^(.*?)(?: (one way|return(?: via same track)?|loop))?$/.exec(simple)!;
  const span = readSpan(time);
  if (!span || span.min <= 0 || span.min > span.max) return null;
  if (span.min >= DAY) return { minutes: span, note: null };

  const expected = km === null ? 0 : (km / KM_PER_HOUR) * 60;
  const { min, max } = span;
  if (way === 'one way' && route === 'return') {
    return check({ min: twice(min), max: twice(max) }, 'Durée de l’aller annoncée, doublée ici pour l’aller-retour', expected);
  }
  // Few people have a car at the other end.
  if (route === 'one-way' && (!way || way === 'one way')) {
    return check({ min, max: twice(max) }, 'Aller simple ; le double s’il faut revenir à pied', expected);
  }
  // Too short for the distance there and back: it may be the way out only. The longer time keeps out of the dark.
  const isTooShort = max * 1.15 < expected;
  const mayBeOneWay = way === 'one way' || (!way && (route === null || (route === 'return' && isTooShort)));
  if (mayBeOneWay && route !== 'loop') return check({ min, max: twice(max) }, 'Aller seul ou aller-retour : pas précisé, d’où la fourchette large', expected);
  return check(span, null, expected);
}

/** There and back. From 12 hours each way, one day out and one day back: a day here is one of walking, not 24 hours on foot. */
const twice = (minutes: number) => (minutes * 2 < DAY ? minutes * 2 : 2 * DAY);

/** Nobody walks that fast: the time is that of a part of the track. */
const check = (minutes: WalkTime['minutes'], note: string | null, expected: number) =>
  minutes.max < expected * 0.6 ? null : { minutes, note };

const inMinutes = (amount: string, unit: string, more = '0') =>
  Math.round(Number(amount) * (unit === 'hr' ? 60 : 1)) + Number(more);

function readSpan(time: string): WalkTime['minutes'] | null {
  const days = DAYS.exec(time);
  if (days) return { min: Number(days[1]) * DAY, max: Number(days[2] ?? days[1]) * DAY };
  const found = SPAN.exec(time);
  if (!found) return null;
  const [, from, fromUnit, fromMinutes, to, unit, minutes] = found;
  const max = inMinutes(to!, unit!, minutes);
  return { min: from ? inMinutes(from, fromUnit ?? unit!, fromMinutes) : max, max };
}
