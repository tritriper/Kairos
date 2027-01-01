import type { ReactNode } from 'react';
import { Link, useLocation } from 'react-router';
import type { Entry } from '../../shared/notebook.ts';
import { TYPES } from '../../shared/vocabulary.ts';
import { Icon } from '../Icon.tsx';
import { TypeIcon } from '../spacetime/TypeIcon.tsx';
import { Lead } from './Lead.tsx';
import type { Found } from './select.ts';
import { distanceText, durationText, endOfOngoing, priceText, shortWarnings, slotText } from './texts.ts';

interface Props {
  found: Found;
  /** To recall what the person keeps about it. */
  entry?: Entry | undefined;
  isOneDay: boolean;
  firstDay: string;
  isOver?: boolean;
  /** Alone on the map: there is room for what it is about. */
  isAlone?: boolean;
  children?: ReactNode;
}

/** One opportunity in the list. Opens its page. */
export function Row({ found, entry, isOneDay, firstDay, isOver = false, isAlone = false, children }: Props) {
  const { search } = useLocation();
  const { opportunity: o, km, slot, otherDays } = found;
  const facts = [
    o.minutes && o.type !== 'sleep' && durationText(o.minutes),
    // Its last day is already the big number.
    slot && !endOfOngoing(slot, firstDay) && slotText(slot, firstDay),
    // Hours we could not read are better shown raw than lost.
    found.doubts.includes('hours') && o.time.kind === 'recurring' && o.time.hours,
    otherDays > 0 && `+ ${otherDays} date${otherDays > 1 ? 's' : ''}`,
    slot && km !== null && `${o.place.exact ? '' : 'env. '}${distanceText(km)}`,
    o.place.name,
    priceText(o.price),
    ...[o, ...(o.others ?? [])].map((each) => each.source.site),
  ].filter((fact) => typeof fact === 'string');
  const { questions, warnings } = isOver ? { questions: [], warnings: ['terminé'] } : shortWarnings(found, { firstDay, isOneDay });
  return (
    <li>
      <Link className="found" to={{ pathname: `/fiche/${encodeURIComponent(o.id)}`, search }}>
        <Lead found={found} isOneDay={isOneDay} firstDay={firstDay} />
        <span className="what">
          <strong>{o.name}</strong>
          <small className="facts">
            {entry && (entry.favourite || entry.done || entry.note.trim()) && (
              <span className="mark">
                {entry.favourite && <Icon name="star" label="favori" />}
                {entry.done && <Icon name="check" label="fait" />}
                {entry.note.trim() && <Icon name="note" label="note" />}
              </span>
            )}
            <span><TypeIcon type={o.type} />{TYPES[o.type]}</span>
            {questions.map((question) => <span key={question} className="warn">{question}</span>)}
            {[...new Set(facts)].map((fact) => <span key={fact}>{fact}</span>)}
          </small>
          {isAlone && o.summary && <span className="about">{o.summary}</span>}
          {warnings.length > 0 && <small className="warn">{warnings.join(', ')}</small>}
        </span>
      </Link>
      {children}
    </li>
  );
}
