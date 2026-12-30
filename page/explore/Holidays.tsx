import { useMemo } from 'react';
import type { PlaceName } from '../../shared/place-name.ts';
import { kept } from '../data.tsx';
import { dayOf, type Range } from './days.ts';
import { holidaysIn } from './holidays.ts';
import type { Point } from './select.ts';
import { dayText } from './texts.ts';

const NO_PLACES: PlaceName[] = [];
/** Beyond, they no longer fit on a line or two. */
const MAX_IN_LINE = 2;

/** The public holidays of the range: about the day, not something to do. */
export function Holidays({ range, center, now }: { range: Range; center: Point | null; now: string }) {
  const places = kept.places.use().items ?? NO_PLACES;
  const holidays = useMemo(() => holidaysIn(range, center, places), [range, center, places]);
  if (holidays.length === 0) return null;
  const isOneDay = dayOf(range.start) === dayOf(range.end);
  const texts = holidays.map(({ day, name }) => (isOneDay ? name : `${name} (${dayText(day, now).replaceAll(' ', '\u00a0')})`));
  if (texts.length <= MAX_IN_LINE) {
    return <p className="holidays">{texts.length > 1 ? 'Fériés' : 'Férié'} : {texts.join(', ')}. Horaires à vérifier</p>;
  }
  return (
    <details className="holidays">
      <summary className="opens">{texts.length} jours fériés, horaires à vérifier</summary>
      <ul>{texts.map((text) => <li key={text}>{text}</li>)}</ul>
    </details>
  );
}
