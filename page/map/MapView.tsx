import 'maplibre-gl/dist/maplibre-gl.css';
import './map.css';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';
import { Link, useLocation } from 'react-router';
import type { PlaceName } from '../../shared/place-name.ts';
import type { Tile, Track } from '../../shared/map.ts';
import { kept } from '../data.tsx';
import { IconButton } from '../Icon.tsx';
import type { Spot, View } from '../explore/address.ts';
import type { Range } from '../explore/days.ts';
import type { Idea } from '../explore/ideas.ts';
import { favouritesOf } from '../explore/notebook.ts';
import { notebookStore } from '../explore/notebook-store.ts';
import type { Point, Selection } from '../explore/select.ts';
import { instantText } from '../offline/texts.ts';
import { useIsMaintainer } from '../person.ts';
import { Drawing, type Scene } from './drawing.ts';
import { choose, chosenStore, lastView, NOTHING } from './map-store.ts';
import { Sheet } from './Sheet.tsx';
import { favouritesOnMap, shownOnMap } from './shown.ts';
import { StreetsSource, streetsStore } from './streets.ts';

const NO_PLACES: PlaceName[] = [];
const NO_TILES: Tile[] = [];
const NO_TRACKS: Track[] = [];

function watchNetwork(onChange: () => void): () => void {
  const names = ['online', 'offline'];
  for (const name of names) window.addEventListener(name, onChange);
  return () => names.forEach((name) => window.removeEventListener(name, onChange));
}

/** The library needs it, and fails without. */
function hasWebGl(): boolean {
  const context = document.createElement('canvas').getContext('webgl2');
  // Browsers only allow a few at a time.
  context?.getExtension('WEBGL_lose_context')?.loseContext();
  return context !== null;
}

interface Props {
  all: Idea[];
  selection: Selection;
  view: View;
  center: Point | null;
  now: string;
  range: Range;
  onSpot: (spot: Spot) => void;
  onOnlyFavourites: (isOn: boolean) => void;
}

/** The same opportunities as the list, on the streets and the relief of the country. Touching a point lists what is there. */
export function MapView({ all, selection, view: { spot, radius, onlyFavourites }, center, now, range, onSpot, onOnlyFavourites }: Props) {
  const chosen = chosenStore.use();
  const settings = { pathname: '/reglages', search: useLocation().search };
  const places = kept.places.use().items ?? NO_PLACES;
  const runsSources = useIsMaintainer();
  const tiles = kept.tiles.use();
  const { checkedAt } = kept.opportunities.use();
  const tracks = kept.tracks.use().items ?? NO_TRACKS;
  const { saved, isReachable } = streetsStore.use();
  const isOnline = useSyncExternalStore(watchNetwork, () => navigator.onLine);
  const serverStreets = kept.streets.use().items;
  const newest = serverStreets?.[0];
  const [isAway, setIsAway] = useState(false);
  const [canDraw] = useState(hasWebGl);

  // What is on the phone opens at once and without network, even when the server has something newer.
  const [version, size, isSaved] = saved ? [saved.version, saved.size, true] : [newest?.version, newest?.size, false];
  const streets = useMemo(
    () => (version === undefined || size === undefined ? null : new StreetsSource({ version, size }, isSaved)),
    [isSaved, size, version],
  );

  const notebook = notebookStore.use();
  const favourites = useMemo(() => (onlyFavourites ? favouritesOf(notebook, all) : null), [all, notebook, onlyFavourites]);
  const shown = useMemo(() => {
    const asked = all.find((o) => o.id === chosen.asked);
    const seen = { center, range, now };
    return favourites ? favouritesOnMap(favourites, asked, seen) : shownOnMap(selection, asked, seen);
  }, [all, center, chosen.asked, favourites, now, range, selection]);
  const scene = useMemo((): Scene => ({
    pins: shown.map(({ found: { opportunity, rarity }, when }) => ({ opportunity, isDated: rarity > 0, isLater: when !== 'asked' })),
    area: center && { ...center, radius },
    spread: favourites && favourites.map(({ place }) => place),
    chosen: { ids: new Set(chosen.ids), point: chosen.point },
    places,
    tiles: tiles.items ?? NO_TILES,
    tracks,
    streets,
    // At the opening without network, nothing has failed yet.
    areStreetsMissing: !isSaved && (!isReachable || !isOnline),
  }), [center, chosen, favourites, isOnline, isReachable, isSaved, places, radius, shown, streets, tiles.items, tracks]);

  const box = useRef<HTMLDivElement>(null);
  const drawing = useRef<Drawing>(null);
  const isPlaced = useRef(false);
  const over = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!canDraw) return;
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
  }, [canDraw]);

  const around = center ? `${spot === 'here' ? 'here' : `${center.lat},${center.lon}`} ${radius}` : 'country';
  const area = onlyFavourites ? 'favourites' : around;
  useEffect(() => drawing.current?.show(scene), [scene]);
  // Newer streets may have replaced the ones this page knows.
  useEffect(() => {
    if (!isReachable) void kept.streets.check();
  }, [isReachable]);
  // Only another area moves the map, never fresher data.
  useEffect(() => {
    const one = drawing.current;
    if (!one) return;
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
    if (chosen.ids.length > 0 || chosen.point) drawing.current?.reveal(over.current!.offsetHeight);
  }, [chosen]);

  return (
    <>
      {!canDraw && <p className="notice warn">Ce navigateur ne sait pas dessiner la carte. Essaie avec un autre, à jour.</p>}
      {!streets && serverStreets && (
        <p className="notice">Pas encore de rues. {runsSources && <Link className="link" to="/sources">Récupérer les rues</Link>}</p>
      )}
      {!streets && tiles.items === null && <p className="notice">{tiles.failure ? 'Le relief n’est pas arrivé jusqu’ici.' : 'Le relief arrive…'}</p>}
      {streets && !isSaved && !isReachable && (
        <p className="notice">Rues indisponibles sans réseau. <Link className="link" to={settings}>Les garder sur ce téléphone</Link></p>
      )}
      {favourites && (
        <p className="notice" role="status">
          {favourites.length === 0 ? 'Pas encore de favori. Ouvre une fiche, puis touche l’étoile.'
            : `${favourites.length} favori${favourites.length > 1 ? 's' : ''}, partout et à toutes les dates`}
        </p>
      )}
      <section className="map" aria-label="Carte">
        <div className="canvas" ref={box} />
        <div className="over" ref={over}>
          <div className="map-actions">
            <small>
              {checkedAt && <><Link to={settings}>Données du {instantText(checkedAt, now)}</Link><br /></>}
              {streets && <><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap</a>, </>}
              relief LINZ, tracés DOC
            </small>
            <IconButton icon="star" label="Mes favoris" className="boxed" aria-pressed={onlyFavourites} onClick={() => onOnlyFavourites(!onlyFavourites)} />
            {isAway && <IconButton icon="recenter" label="Recentrer" className="boxed" onClick={() => drawing.current!.goHome(true)} />}
          </div>
          <Sheet
            chosen={chosen} shown={shown} center={center} now={now} range={range} places={places} onSpot={onSpot}
            onClose={() => {
              choose({});
              drawing.current!.focus();
            }}
          />
        </div>
      </section>
    </>
  );
}
