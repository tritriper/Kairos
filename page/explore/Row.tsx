import { priceText, dayParts, dayText, DOUBTS, distanceText, durationText, hourText, slotText } from './texts.ts';
import { TYPES } from '../../shared/vocabulary.ts';
import { dayOf, hasHour, isNight } from './days.ts';
import type { Found } from './select.ts';

/** One opportunity in the list. The number on the left says when, or how far for what is always there. */
export function Row({ found, isOneDay, firstDay }: { found: Found; isOneDay: boolean; firstDay: string }) {
  const { opportunity: o, km, slot, doubts } = found;
  const facts = [
    TYPES[o.type],
    o.minutes && o.type !== 'sleep' && durationText(o.minutes),
    slot && slotText(slot, firstDay),
    // Hours we could not read are better shown raw than lost.
    doubts.includes('hours') && o.time.kind === 'recurring' && o.time.hours,
    found.otherDays > 0 && `+ ${found.otherDays} date${found.otherDays > 1 ? 's' : ''}`,
    slot && km !== null && `${o.place.exact ? '' : 'env. '}${distanceText(km)}`,
    o.place.name,
    priceText(o.price),
    o.source.site,
  ].filter((fact) => typeof fact === 'string');
  const warnings = [
    o.closedUntil && o.closedUntil > firstDay && `rouvre ${dayText(o.closedUntil)}`,
    ...(slot && isOneDay && !hasHour(slot.start) ? [...doubts, 'time' as const] : doubts).map((doubt) => DOUBTS[doubt]),
  ].filter(Boolean);
  return (
    <li>
      <a className="found" href={o.source.url} target="_blank" rel="noreferrer">
        <Lead found={found} isOneDay={isOneDay} firstDay={firstDay} />
        <span className="what">
          <strong>{o.name}</strong>
          <small className="facts">{facts.map((fact) => <span key={fact}>{fact}</span>)}</small>
          {warnings.length > 0 && <small className="warn">{warnings.join(', ')}</small>}
        </span>
      </a>
    </li>
  );
}

function Lead({ found: { km, slot, opportunity: o }, isOneDay, firstDay }: Parameters<typeof Row>[0]) {
  if (slot && isOneDay && hasHour(slot.start) && dayOf(slot.start) >= firstDay) {
    const [hours, minutes] = hourText(slot.start).split(' h');
    return <span className="lead"><b>{hours}</b><i>h{minutes && <br />}{minutes}</i></span>;
  }
  if (slot) {
    // What began earlier is there from the first day asked for; a night keeps the day it began.
    const { weekday, number, month } = dayParts(slot.start > firstDay || isNight(slot) ? slot.start : firstDay);
    return <span className="lead"><b>{number}</b><i>{weekday}<br />{month}</i></span>;
  }
  if (km === null) return null;
  const [number, unit] = distanceText(km).split(' ');
  return <span className="lead"><b>{number}</b><i>{unit}{!o.place.exact && <><br />env.</>}</i></span>;
}
