import { dayOf, hasHour, isNight } from './days.ts';
import type { Found } from './select.ts';
import { dayParts, distanceText, hourText } from './texts.ts';

interface Props {
  found: Pick<Found, 'km' | 'slot' | 'opportunity'>;
  /** The day is known from the range: show the hour. */
  isOneDay: boolean;
  firstDay: string;
}

/** The number that matters most: when, or how far for what is always there. */
export function Lead({ found: { km, slot, opportunity: o }, isOneDay, firstDay }: Props) {
  if (slot && isOneDay && hasHour(slot.start) && dayOf(slot.start) >= firstDay) {
    const [hours, minutes] = hourText(slot.start).split(' h');
    return <span className="lead"><b>{hours}</b><i>h{minutes && <br />}{minutes}</i></span>;
  }
  if (slot) {
    // What began earlier is there from the first day asked for; a night keeps the day it began.
    const { weekday, number, month } = dayParts(slot.start > firstDay || isNight(slot) ? slot.start : firstDay, firstDay);
    return <span className="lead"><b>{number}</b><i>{weekday}<br />{month}</i></span>;
  }
  if (km === null) return null;
  const [number, unit] = distanceText(km).split(' ');
  return <span className="lead"><b>{number}</b><i>{unit}{!o.place.exact && <><br />env.</>}</i></span>;
}
