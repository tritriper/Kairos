import type { Opportunity } from '../../shared/opportunity.ts';
import { TYPES, type OpportunityType } from '../../shared/vocabulary.ts';
import { dayOf, daysBetween, hasHour, isNight, type Range, type Slot } from './days.ts';
import { LABELS } from './families.ts';
import { readHours, withoutReasons } from './opening-hours.ts';
import type { Doubt, Found } from './select.ts';

/** Past that, a day and a month could be those of this year or the next. */
const FAR_DAYS = 300;

const parts = new Intl.DateTimeFormat('fr', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' });

/** « jeu. », « 11 », « févr. »; or « févr. 2032 » when that is far from the day it is seen from. */
export function dayParts(day: string, from = day): { weekday: string; number: string; month: string } {
  const found = Object.fromEntries(parts.formatToParts(new Date(dayOf(day))).map((p) => [p.type, p.value]));
  const isFar = Math.abs(daysBetween(dayOf(from), dayOf(day))) > FAR_DAYS;
  return { weekday: found.weekday!, number: found.day!, month: isFar ? `${found.month} ${day.slice(0, 4)}` : found.month! };
}

/** « jeu. 11 févr. », with the year when it could be mistaken, seen from another day. */
export function dayText(day: string, from = day): string {
  const { weekday, number, month } = dayParts(day, from);
  return `${weekday} ${number} ${month}`;
}

/** « Février », with the year when it is not the one it is seen from. */
export const monthText = (month: string, from: string) =>
  capital(new Date(month).toLocaleDateString('fr', { timeZone: 'UTC', month: 'long', ...(month.slice(0, 4) === from.slice(0, 4) ? {} : { year: 'numeric' }) }));

/** « 15 h » or « 19 h 30 ». */
export function hourText(time: string): string {
  const minutes = time.slice(14, 16);
  return `${Number(time.slice(11, 13))} h${minutes === '00' ? '' : ` ${minutes}`}`;
}

/** « 45 min », « 5 h 30 » or « 3 jours ». */
export function durationText(minutes: NonNullable<Opportunity['minutes']>): string {
  const [min, max] = [oneDuration(minutes.min), oneDuration(minutes.max)];
  if (min === max) return min;
  const unit = / (h|jours)$/;
  return min.match(unit)?.[1] === max.match(unit)?.[1] && unit.test(min) ? `${min.replace(unit, '')} à ${max}` : `${min} à ${max}`;
}

function oneDuration(total: number): string {
  if (total >= 1440) {
    const days = Math.ceil(total / 1440);
    return days === 1 ? '1 jour' : `${days} jours`;
  }
  const [hours, minutes] = [Math.floor(total / 60), Math.round(total % 60)];
  if (hours === 0) return `${minutes} min`;
  return minutes === 0 ? `${hours} h` : `${hours} h ${String(minutes).padStart(2, '0')}`;
}

/** Null when nobody knows. */
export function priceText(price: Opportunity['price']): string | null {
  if (price.kind === 'unknown') return null;
  if (price.kind === 'free') return 'gratuit';
  const { min, max } = price;
  if (min === null && max === null) return 'payant';
  if (min === null) return `jusqu’à ${max} $`;
  if (max === null) return `dès ${min} $`;
  return min === max ? `${min} $` : `${min} à ${max} $`;
}

/** « 800 m », « 4,5 km », « 27 km ». */
export function distanceText(km: number): string {
  if (km < 0.95) return `${Math.max(50, Math.round(km * 20) * 50)} m`;
  return `${km.toLocaleString('fr', { maximumFractionDigits: km < 9.5 ? 1 : 0 })} km`;
}

/** What a range covers, to head the list: « Du lun. 8 au dim. 14 févr. ». */
export function rangeText(range: Range, now: string): string {
  const [from, to] = [dayOf(range.start), dayOf(range.end)];
  const isWholeStart = range.start.endsWith('T00:00');
  const isWholeEnd = range.end.endsWith('T23:59');
  if (from === to) {
    const hours = isWholeEnd
      ? isWholeStart ? '' : `, dès ${hourText(range.start)}`
      : `, ${hourText(range.start)} à ${hourText(range.end)}`;
    return capital(dayText(from, now) + hours);
  }
  const { weekday, number, month } = dayParts(from, now);
  const firstDay = month === dayParts(to, now).month ? `${weekday} ${number}` : dayText(from, now);
  const start = isWholeStart || range.start === now ? firstDay : `${firstDay} ${hourText(range.start)}`;
  const end = isWholeEnd ? dayText(to, now) : `${dayText(to, now)} ${hourText(range.end)}`;
  return `Du ${start} au ${end}`;
}

/** The same in as few words as possible, for the button of the dates: « 11 – 17 févr. ». */
export function shortRangeText(range: Range, now: string): string {
  const [from, to] = [dayOf(range.start), dayOf(range.end)];
  const [first, last] = [dayParts(from, now), dayParts(to, now)];
  const isWholeStart = range.start.endsWith('T00:00') || range.start === now;
  const isWholeEnd = range.end.endsWith('T23:59');
  const hours = [!isWholeStart && hourText(range.start), !isWholeEnd && hourText(range.end)] as const;
  if (from === to) {
    const day = from === dayOf(now) ? 'Aujourd’hui' : capital(dayText(from, now));
    if (isWholeStart) return isWholeEnd ? day : `${day}, jusqu’à ${hours[1]}`;
    return isWholeEnd ? `${day}, dès ${hours[0]}` : `${day}, ${hours[0]} – ${hours[1]}`;
  }
  const start = [ordinal(first.number), (first.month !== last.month || hours[0]) && first.month, hours[0]];
  const end = [ordinal(last.number), last.month, hours[1]];
  return [start, end].map((words) => words.filter(Boolean).join(' ')).join(' – ');
}

const ordinal = (number: string) => (number === '1' ? '1er' : number);

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** Hours of a session, or its last day when it lasts several, seen from a day. Null when only the day is known. */
export function slotText(slot: Slot, from: string): string | null {
  const { start, end } = slot;
  if (end !== null && dayOf(end) !== dayOf(start) && !isNight(slot)) {
    return dayOf(end) <= from ? 'dernier jour' : `jusqu’au ${dayText(end, from)}`;
  }
  if (!hasHour(start)) return null;
  if (end === null) return `${hourText(start)}, fin inconnue`;
  return hasHour(end) ? `${hourText(start)} à ${hourText(end)}` : `dès ${hourText(start)}`;
}

/** The last day of what began before the day it is seen from, and still goes on after it: its first day no longer matters. */
export function endOfOngoing(slot: Slot, from: string): string | null {
  const { start, end } = slot;
  return end !== null && dayOf(start) < from && dayOf(end) > from && !isNight(slot) ? dayOf(end) : null;
}

export const DOUBTS: Record<Doubt, string> = {
  date: 'date à confirmer',
  hours: 'horaires à vérifier',
  time: 'heure à vérifier',
  duration: 'durée à vérifier',
  'too-long': 'peut-être trop long',
};

/** What many sites leave out: one word is enough in a list. */
const QUESTIONS: Partial<Record<Doubt, string>> = { hours: 'horaires ?', time: 'heure ?', duration: 'durée ?' };

type Doubtful = Pick<Found, 'opportunity' | 'slot' | 'doubts'>;
interface Seen {
  firstDay: string;
  isOneDay: boolean;
}

/** What has to be checked before going. */
export function warningTexts(found: Doubtful, seen: Seen): string[] {
  const { reopens, all } = warningsOf(found, seen);
  return [...reopens, ...all.map((doubt) => DOUBTS[doubt])];
}

/** The same for a line of the list: what is only unknown in a word, what may spoil the day in full. */
export function shortWarnings(found: Doubtful, seen: Seen): { questions: string[]; warnings: string[] } {
  const { reopens, all } = warningsOf(found, seen);
  return {
    questions: all.flatMap((doubt) => QUESTIONS[doubt] ?? []),
    warnings: [...reopens, ...all.filter((doubt) => !QUESTIONS[doubt]).map((doubt) => DOUBTS[doubt])],
  };
}

function warningsOf({ opportunity: o, slot, doubts }: Doubtful, { firstDay, isOneDay }: Seen) {
  const isHourMissing = slot && !hasHour(slot.start) && (isOneDay || slotText(slot, firstDay) === null);
  const all: Doubt[] = isHourMissing ? [...doubts, 'time'] : doubts;
  // With a session, its date already says when it starts again.
  const reopens = !slot && o.closedUntil && o.closedUntil > firstDay ? [`rouvre ${dayText(o.closedUntil, firstDay)}`] : [];
  return { reopens, all };
}

/** Why it is ranked there, with the words of the radar: « Festival 5/5, seulement ces dates, à 4 km ». */
export function whyText({ axis, rarity, isLiked, km, opportunity: o }: Omit<Found, 'points'>): string {
  const texts = [
    axis ? `${LABELS[axis.key]} ${axis.level}/5` : 'coupé dans tes intérêts',
    rarity === 2 && 'seulement ces dates',
    rarity === 1 && (o.time.kind === 'dated' ? 'sur une longue période' : 'certains jours seulement'),
    isLiked && 'ressemble à un favori',
    o.interest && `intérêt ${o.interest.basis === 'rated' ? 'noté' : 'estimé'} ${o.interest.level}/5`,
    km !== null && `à ${o.place.exact ? '' : 'env. '}${distanceText(km)}`,
  ];
  return texts.filter(Boolean).join(', ');
}

const DAYS: Record<string, string> = { Mo: 'lun.', Tu: 'mar.', We: 'mer.', Th: 'jeu.', Fr: 'ven.', Sa: 'sam.', Su: 'dim.', PH: 'fériés' };
const MONTHS: Record<string, string> = {
  Jan: 'janv.', Feb: 'févr.', Mar: 'mars', Apr: 'avr.', May: 'mai', Jun: 'juin', Jul: 'juil.', Aug: 'août', Sep: 'sept.', Oct: 'oct.', Nov: 'nov.', Dec: 'déc.',
};
const MONTH = new RegExp(String.raw`\b(?:${Object.keys(MONTHS).join('|')})\b`, 'g');
/** « Dec 25,26 ». The « 09 » of « Apr 09:00 » is an hour. */
const DATES = new RegExp(String.raw`\b(${Object.keys(MONTHS).join('|')}) (\d+(?!:?\d)(?:\s*,\s*\d+(?!:?\d))*)`, 'g');
const RANKS: Record<string, string> = { '1': '1er', '-1': 'dernier' };

/** Opening hours in French, or as the site wrote them when they are not understood. */
export function hoursText(hours: string): string {
  if (!readHours(hours) || /\bPH (?!off|closed|\d)/.test(hours)) return hours;
  if (hours.trim() === '24/7') return 'jour et nuit';
  return withoutReasons(hours)
    .replace(DATES, (_, month, days) => `${days.replace(/\s*,\s*/g, ' et ')} ${MONTHS[month]}`)
    .replace(MONTH, (month) => MONTHS[month]!)
    .replace(/:(?=\s)/g, '')
    .replace(/(\w\w)\[([^\]]+)\]/g, (_, day, ranks) =>
      `${ranks.split(',').map((rank: string) => RANKS[rank] ?? `${rank}e`).join(' et ')} ${DAYS[day]}`)
    .replace(/\b(Mo|Tu|We|Th|Fr|Sa|Su|PH)\b/g, (day) => DAYS[day]!)
    .replace(/\s*-\s*/g, ' à ')
    .replace(/(\d?\d):(\d\d)\+?/g, (time, h, m) => `${time.endsWith('+') ? 'dès ' : ''}${Number(h)} h${m === '00' ? '' : ` ${m}`}`)
    .replace(/\b(off|closed)\b/g, 'fermé')
    .replace(/\s*,\s*/g, ', ')
    .replace(/\s*;\s*/g, ' ; ');
}

const PLURALS: Record<OpportunityType, string> = {
  event: 'Événements',
  market: 'Marchés',
  race: 'Courses',
  walk: 'Randos',
  museum: 'Musées',
  sleep: 'Dormir',
  nature: 'Nature',
  service: 'Pratique',
};

export const typeText = (type: OpportunityType, count: number) => (count > 1 ? PLURALS[type] : TYPES[type]);
