import type { PlaceName } from '../../shared/place-name.ts';
import type { Spot } from '../explore/address.ts';
import { dayOf, type Range } from '../explore/days.ts';
import { notebookStore } from '../explore/notebook-store.ts';
import { Row } from '../explore/Row.tsx';
import { distance, type Found, type Point } from '../explore/select.ts';
import { distanceText } from '../explore/texts.ts';
import { chosenStore, type Chosen } from './map-store.ts';
import { nameOf } from './near.ts';

interface Props {
  chosen: Chosen | null;
  founds: Found[];
  center: Point | null;
  range: Range;
  places: PlaceName[];
  onSpot: (spot: Spot) => void;
}

/** Over the bottom of the map: what is at the point that was touched, as in the list, or a way to look around it. */
export function Sheet({ chosen, founds, center, range, places, onSpot }: Props) {
  const notebook = notebookStore.use();
  const close = <button className="link" onClick={() => chosenStore.set(null)}>Fermer</button>;
  if (!chosen) return null;
  if ('point' in chosen) {
    const name = nameOf(chosen.point, places);
    return (
      <section className="sheet" aria-label="Point touché">
        <div className="heading">
          <h2>{name} {center && <span>à {distanceText(distance(center, chosen.point))}</span>}</h2>
          {close}
        </div>
        <button className="button" onClick={() => onSpot({ ...chosen.point, name })}>Chercher autour de ce point</button>
      </section>
    );
  }
  const ids = new Set(chosen.ids);
  const here = founds.filter((found) => ids.has(found.opportunity.id));
  if (here.length === 0) return null;
  const firstDay = dayOf(range.start);
  return (
    <section className="sheet" aria-label="Au point touché">
      <div className="heading"><h2>{here.length} idée{here.length > 1 && 's'} ici</h2>{close}</div>
      <ol className="list">
        {here.map((found) => (
          <Row
            key={found.opportunity.id}
            found={found}
            entry={notebook[found.opportunity.id]}
            isOneDay={firstDay === dayOf(range.end)}
            firstDay={firstDay}
          />
        ))}
      </ol>
    </section>
  );
}
