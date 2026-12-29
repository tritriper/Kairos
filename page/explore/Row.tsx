import type { ReactNode } from 'react';
import { Link, useLocation } from 'react-router';
import type { Entry } from '../../shared/notebook.ts';
import { TYPES } from '../../shared/vocabulary.ts';
import { Lead } from './Lead.tsx';
import type { Found } from './select.ts';
import { distanceText, durationText, priceText, slotText, warningTexts } from './texts.ts';

interface Props {
  found: Found;
  /** To recall what the person keeps about it. */
  entry?: Entry | undefined;
  isOneDay: boolean;
  firstDay: string;
  isOver?: boolean;
  children?: ReactNode;
}

/** One opportunity in the list. Opens its page. */
export function Row({ found, entry, isOneDay, firstDay, isOver = false, children }: Props) {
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
    ...[o, ...(o.others ?? [])].map((each) => each.source.site),
  ].filter((fact) => typeof fact === 'string');
  const warnings = isOver ? ['terminé'] : warningTexts(found, { firstDay, isOneDay });
  const marks = [entry?.favourite && 'favori', entry?.done && 'fait', entry?.note.trim() && 'note'].filter(Boolean);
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
          {warnings.length > 0 && <small className="warn">{warnings.join(', ')}</small>}
        </span>
      </Link>
      {children}
    </li>
  );
}
