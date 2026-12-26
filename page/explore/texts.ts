import type { Opportunity } from '../../shared/opportunity.ts';
import { TYPES, type OpportunityType } from '../../shared/vocabulary.ts';
import { dayOf, hasHour, isNight, type Range, type Slot } from './days.ts';
import { LABELS } from './interests.ts';
import type { Doubt, Found } from './select.ts';

const parts = new Intl.DateTimeFormat('fr', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' });

/** « jeu. », « 11 », « févr. ». */
export function dayParts(day: string): { weekday: string; number: string; month: string } {
  const found = Object.fromEntries(parts.formatToParts(new Date(dayOf(day))).map((p) => [p.type, p.value]));
  return { weekday: found.weekday!, number: found.day!, month: found.month! };
}

/** « jeu. 11 févr. » */
export function dayText(day: string): string {
  const { weekday, number, month } = dayParts(day);
  return `${weekday} ${number} ${month}`;
}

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
    return capital(dayText(from) + hours);
  }
  const { weekday, number, month } = dayParts(from);
  const firstDay = month === dayParts(to).month ? `${weekday} ${number}` : dayText(from);
  const start = isWholeStart || range.start === now ? firstDay : `${firstDay} ${hourText(range.start)}`;
  const end = isWholeEnd ? dayText(to) : `${dayText(to)} ${hourText(range.end)}`;
  return `Du ${start} au ${end}`;
}

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** Hours of a session, or its last day when it lasts several, seen from a day. Null when only the day is known. */
export function slotText(slot: Slot, from: string): string | null {
  const { start, end } = slot;
  if (end !== null && dayOf(end) !== dayOf(start) && !isNight(slot)) {
    return dayOf(end) <= from ? 'dernier jour' : `jusqu’au ${dayText(end)}`;
  }
  if (!hasHour(start)) return null;
  if (end === null) return `${hourText(start)}, fin inconnue`;
  return hasHour(end) ? `${hourText(start)} à ${hourText(end)}` : `dès ${hourText(start)}`;
}

export const DOUBTS: Record<Doubt, string> = {
  date: 'date à confirmer',
  hours: 'horaires à vérifier',
  time: 'heure à vérifier',
  duration: 'durée à vérifier',
  'too-long': 'peut-être trop long',
};

/** Why it is ranked there, with the words of the radar: « Festival 5/5, seulement ces dates ». */
export function whyText({ axis, rarity, isLiked, opportunity: { interest } }: Omit<Found, 'points'>): string | null {
  const texts = [
    axis && `${LABELS[axis.key]} ${axis.level}/5`,
    ['', 'certains jours seulement', 'seulement ces dates'][rarity],
    isLiked && 'ressemble à un favori',
    interest && `intérêt ${interest.basis === 'rated' ? 'noté' : 'estimé'} ${interest.level}/5`,
  ].filter(Boolean);
  return texts.length > 0 ? texts.join(', ') : null;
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
