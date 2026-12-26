import 'leaflet/dist/leaflet.css';
import './map.css';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import type { Opportunity } from '../../shared/opportunity.ts';
import type { PlaceName } from '../../shared/place-name.ts';
import type { Tile, Track } from '../../shared/map.ts';
import { kept } from '../data.tsx';
import type { Spot, View } from '../explore/address.ts';
import type { Range } from '../explore/days.ts';
import { lookUp, type Point, type Selection } from '../explore/select.ts';
import { Drawing, type Scene } from './drawing.ts';
import { chosenStore, lastView } from './map-store.ts';
import { Sheet } from './Sheet.tsx';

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
  const tiles = kept.tiles.use().items;
  const tracks = kept.tracks.use().items ?? NO_TRACKS;
  const [isAway, setIsAway] = useState(false);

  const founds = useMemo(
    () => [...selection.dated, ...selection.always, ...selection.sleep, ...selection.tomorrow],
    [selection],
  );
  /** Asked from its page, but not in the list. */
  const extra = useMemo(() => {
    if (!chosen || !('ids' in chosen) || !chosen.isAsked) return null;
    const [id] = chosen.ids;
    const o = !founds.some((found) => found.opportunity.id === id) && all.find((one) => one.id === id);
    return o ? lookUp(o, center, range, now) : null;
  }, [all, center, chosen, founds, now, range]);

  const scene = useMemo((): Scene => ({
    pins: [...(extra ? [extra] : []), ...founds].map(({ opportunity, rarity }) => ({ opportunity, isDated: rarity > 0 })),
    area: center && { ...center, radius },
    chosen: {
      ids: new Set(chosen && 'ids' in chosen ? chosen.ids : []),
      point: chosen && 'point' in chosen ? chosen.point : null,
    },
    places,
    tiles: tiles ?? NO_TILES,
    tracks,
  }), [center, chosen, extra, founds, places, radius, tiles, tracks]);

  const box = useRef<HTMLDivElement>(null);
  const drawing = useRef<Drawing>(null);
  const isPlaced = useRef(false);
  const over = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const one = new Drawing(box.current!, {
      onPins: (ids) => chosenStore.set({ ids, isAsked: false }),
      // A second touch beside the points closes what the first one opened.
      onPoint: (point) => chosenStore.set(chosenStore.get() ? null : { point }),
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
    const asked = chosenStore.get();
    one.goHome();
    if (isPlaced.current) chosenStore.set(null);
    else if (camera && lastView.area === area) one.camera = camera;
    else if (!camera && asked && 'ids' in asked && asked.isAsked) one.goTo(asked.ids[0]!, over.current!.offsetHeight);
    else chosenStore.set(null);
    lastView.area = area;
    isPlaced.current = true;
  }, [area]);
  useEffect(() => {
    if (chosen) drawing.current!.reveal(over.current!.offsetHeight);
  }, [chosen]);

  return (
    <>
      {tiles?.length === 0 && (
        <p className="notice">Pas encore de relief. <Link className="link" to="/sources">Importer la carte</Link></p>
      )}
      <section className="map" aria-label="Carte">
        <div className="canvas" ref={box} />
        <div className="over" ref={over}>
          <div className="map-actions">
            <small>Relief LINZ, tracés DOC</small>
            {isAway && <button className="button" onClick={() => drawing.current!.goHome()}>Recentrer</button>}
            <button className="button main" onClick={onList}>Liste</button>
          </div>
          <Sheet chosen={chosen} founds={extra ? [extra] : founds} center={center} range={range} places={places} onSpot={onSpot} />
        </div>
      </section>
    </>
  );
}
