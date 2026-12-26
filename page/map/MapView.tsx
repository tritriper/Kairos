import 'leaflet/dist/leaflet.css';
import './map.css';
import { useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Link } from 'react-router';
import type { Opportunity } from '../../shared/opportunity.ts';
import type { PlaceName } from '../../shared/place-name.ts';
import type { Tile, Track } from '../../shared/map.ts';
import { kept } from '../data.tsx';
import type { Spot, View } from '../explore/address.ts';
import type { Range } from '../explore/days.ts';
import type { Point, Selection } from '../explore/select.ts';
import { instantText } from '../offline/texts.ts';
import { useIsMaintainer } from '../person.ts';
import { Drawing, type Scene } from './drawing.ts';
import { choose, chosenStore, lastView, NOTHING } from './map-store.ts';
import { Sheet } from './Sheet.tsx';
import { shownOnMap } from './shown.ts';

const NO_PLACES: PlaceName[] = [];
const NO_TILES: Tile[] = [];
const NO_TRACKS: Track[] = [];

interface Props {
  all: Opportunity[];
  selection: Selection;
  view: View;
  center: Point | null;
  now: string;
  range: Range;
  onSpot: (spot: Spot) => void;
  onList: () => void;
}

/** The same opportunities as the list, on the relief of the country. Touching a point lists what is there. */
export function MapView({ all, selection, view: { spot, radius }, center, now, range, onSpot, onList }: Props) {
  const chosen = chosenStore.use();
  const places = kept.places.use().items ?? NO_PLACES;
  const runsSources = useIsMaintainer();
  const tiles = kept.tiles.use();
  const { checkedAt } = kept.opportunities.use();
  const tracks = kept.tracks.use().items ?? NO_TRACKS;
  const [isAway, setIsAway] = useState(false);

  const shown = useMemo(
    () => shownOnMap(selection, all.find((o) => o.id === chosen.asked), { center, range, now }),
    [all, center, chosen.asked, now, range, selection],
  );
  const scene = useMemo((): Scene => ({
    pins: shown.map(({ found: { opportunity, rarity }, when }) => ({ opportunity, isDated: rarity > 0, isLater: when !== 'asked' })),
    area: center && { ...center, radius },
    chosen: { ids: new Set(chosen.ids), point: chosen.point },
    places,
    tiles: tiles.items ?? NO_TILES,
    tracks,
  }), [center, chosen, places, radius, shown, tiles.items, tracks]);

  const box = useRef<HTMLDivElement>(null);
  const drawing = useRef<Drawing>(null);
  const isPlaced = useRef(false);
  const over = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const one = new Drawing(box.current!, {
      onPins: (ids, isKey) => {
        flushSync(() => choose({ ids }));
        if (isKey) over.current!.querySelector<HTMLElement>('.sheet button')?.focus();
      },
      // A second touch beside the points closes what the first one opened.
      onPoint: (point) => choose(over.current!.querySelector('.sheet') ? {} : { point }),
      onMove: setIsAway,
    });
    drawing.current = one;
    return () => {
      lastView.camera = one.camera;
      drawing.current = null;
      isPlaced.current = false;
      one.remove();
    };
  }, []);

  const area = center ? `${spot === 'here' ? 'here' : `${center.lat},${center.lon}`} ${radius}` : 'country';
  useEffect(() => drawing.current!.show(scene), [scene]);
  // Only another area moves the map, never fresher data.
  useEffect(() => {
    const one = drawing.current!;
    const { camera } = lastView;
    const { asked } = chosenStore.get();
    one.goHome();
    if (isPlaced.current) chosenStore.set(NOTHING);
    else if (camera && lastView.area === area) one.camera = camera;
    else if (!camera && asked) one.goTo(asked, over.current!.offsetHeight);
    else chosenStore.set(NOTHING);
    lastView.area = area;
    isPlaced.current = true;
  }, [area]);
  useEffect(() => {
    // The effect above may just have dropped it.
    if (chosen !== chosenStore.get()) return;
    if (chosen.ids.length > 0 || chosen.point) drawing.current!.reveal(over.current!.offsetHeight);
  }, [chosen]);

  return (
    <>
      {tiles.items === null && <p className="notice">{tiles.failure ? 'Le relief n’est pas arrivé jusqu’ici.' : 'Le relief arrive…'}</p>}
      {tiles.items?.length === 0 && (
        <p className="notice">Pas encore de relief. {runsSources && <Link className="link" to="/sources">Importer la carte</Link>}</p>
      )}
      <section className="map" aria-label="Carte">
        <div className="canvas" ref={box} />
        <div className="over" ref={over}>
          <div className="map-actions">
            <small>
              {checkedAt && <><Link to="/etat">Données du {instantText(checkedAt, now)}</Link><br /></>}
              Relief LINZ, tracés DOC
            </small>
            {isAway && <button className="button" onClick={() => drawing.current!.goHome()}>Recentrer</button>}
            <button className="button main" onClick={onList}>Liste</button>
          </div>
          <Sheet
            chosen={chosen} shown={shown} center={center} now={now} range={range} places={places} onSpot={onSpot}
            onClose={() => {
              choose({});
              box.current!.focus({ preventScroll: true });
            }}
          />
        </div>
      </section>
    </>
  );
}
