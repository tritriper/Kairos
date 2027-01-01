import type { PlaceName } from '../../shared/place-name.ts';
import type { Spot } from '../explore/address.ts';
import { dayOf, type Range } from '../explore/days.ts';
import { entryOf } from '../explore/notebook.ts';
import { notebookStore } from '../explore/notebook-store.ts';
import { Row } from '../explore/Row.tsx';
import { distance, type Point } from '../explore/select.ts';
import { distanceText } from '../explore/texts.ts';
import { IconButton } from '../Icon.tsx';
import type { Chosen } from './map-store.ts';
import { nameOf } from './near.ts';
import type { Shown } from './shown.ts';

const TITLES: Record<Shown['when'], string | null> = {
  asked: null,
  tomorrow: 'Trop tard aujourd’hui, pour demain',
  later: 'Pas au moment choisi',
  over: 'Terminé',
};

interface Props {
  chosen: Chosen;
  shown: Shown[];
  center: Point | null;
  now: string;
  range: Range;
  places: PlaceName[];
  onSpot: (spot: Spot) => void;
  onClose: () => void;
}

/** Over the bottom of the map: what is at the point that was touched, as in the list, or a way to look around it. */
export function Sheet({ chosen: { ids, point }, shown, center, now, range, places, onSpot, onClose }: Props) {
  const notebook = notebookStore.use();
  const close = <IconButton icon="close" label="Fermer" onClick={onClose} />;
  if (point) {
    const name = nameOf(point, places);
    return (
      <section className="sheet" aria-label="Point touché">
        <div className="heading">
          <h2>{name} {center && <span>à {distanceText(distance(center, point))}</span>}</h2>
          {close}
        </div>
        <button className="button" onClick={() => onSpot({ ...point, name })}>Chercher autour de ce point</button>
      </section>
    );
  }
  const wanted = new Set(ids);
  const here = shown.filter(({ found }) => wanted.has(found.opportunity.id));
  if (here.length === 0) return null;
  const isAlone = here.length === 1;
  const isOneDay = dayOf(range.start) === dayOf(range.end);
  // What is over keeps its own date; what comes later is seen from today.
  const firstDay = ({ found, when }: Shown) =>
    dayOf(when === 'over' ? found.slot!.start : when === 'later' ? now : range.start);
  return (
    // Another point starts at its best idea, not where the previous one was scrolled to.
    <section key={ids.join()} className={isAlone ? 'sheet alone' : 'sheet'} aria-label="Au point touché">
      {isAlone ? close : <div className="heading"><h2>{here.length} idées ici</h2>{close}</div>}
      {(Object.keys(TITLES) as Shown['when'][]).map((when) => {
        const rows = here.filter((one) => one.when === when);
        if (rows.length === 0) return null;
        return (
          <div key={when}>
            {TITLES[when] && <h3>{TITLES[when]}</h3>}
            <ol className="list">
              {rows.map((one) => (
                <Row
                  key={one.found.opportunity.id}
                  found={one.found}
                  entry={entryOf(notebook, one.found.opportunity)}
                  isOneDay={isOneDay && when === 'asked'}
                  firstDay={firstDay(one)}
                  isOver={when === 'over'}
                  isAlone={isAlone}
                />
              ))}
            </ol>
          </div>
        );
      })}
    </section>
  );
}
