import { Link, useLocation } from 'react-router';
import { TYPES } from '../../shared/vocabulary.ts';
import { hasHour } from './days.ts';
import { Lead } from './Lead.tsx';
import type { Entry } from './notebook.ts';
import type { Doubt, Found } from './select.ts';
import { dayText, distanceText, DOUBTS, durationText, priceText, slotText } from './texts.ts';

interface Props {
  found: Found;
  entry: Entry | undefined;
  isOneDay: boolean;
  firstDay: string;
}

/** One opportunity in the list. Opens its page. */
export function Row({ found, entry, isOneDay, firstDay }: Props) {
  const { search } = useLocation();
  const { opportunity: o, km, slot, otherDays } = found;
  const facts = [
    TYPES[o.type],
    o.minutes && o.type !== 'sleep' && durationText(o.minutes),
    slot && slotText(slot, firstDay),
    // Hours we could not read are better shown raw than lost.
    found.doubts.includes('hours') && o.time.kind === 'recurring' && o.time.hours,
    otherDays > 0 && `+ ${otherDays} date${otherDays > 1 ? 's' : ''}`,
    slot && km !== null && `${o.place.exact ? '' : 'env. '}${distanceText(km)}`,
    o.place.name,
    priceText(o.price),
    o.source.site,
  ].filter((fact) => typeof fact === 'string');
  const marks = [entry?.favourite && 'favori', entry?.done && 'fait', entry?.note && 'note'].filter(Boolean);
  return (
    <li>
      <Link className="found" to={{ pathname: `/fiche/${encodeURIComponent(o.id)}`, search }}>
        <Lead found={found} isOneDay={isOneDay} firstDay={firstDay} />
        <span className="what">
          <strong>{o.name}</strong>
          <small className="facts">
            {marks.length > 0 && <span className="mark">{marks.join(', ')}</span>}
            {[...new Set(facts)].map((fact) => <span key={fact}>{fact}</span>)}
          </small>
          <Warnings found={found} isOneDay={isOneDay} firstDay={firstDay} />
        </span>
      </Link>
    </li>
  );
}

/** What has to be checked, in orange. */
export function Warnings({ found: { opportunity: o, slot, doubts }, isOneDay, firstDay }: Pick<Props, 'isOneDay' | 'firstDay'> & {
  found: Pick<Found, 'opportunity' | 'slot' | 'doubts'>;
}) {
  const isHourMissing = slot && !hasHour(slot.start) && (isOneDay || slotText(slot, firstDay) === null);
  const all: Doubt[] = isHourMissing ? [...doubts, 'time'] : doubts;
  const texts = [
    // With a session, its date already says when it starts again.
    !slot && o.closedUntil && o.closedUntil > firstDay && `rouvre ${dayText(o.closedUntil)}`,
    ...all.map((doubt) => DOUBTS[doubt]),
  ].filter(Boolean);
  return texts.length > 0 && <small className="warn">{texts.join(', ')}</small>;
}
