import 'maplibre-gl/dist/maplibre-gl.css';
import './map.css';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { Link, useLocation } from 'react-router';
import type { PlaceName } from '../../shared/place-name.ts';
import type { Tile, Track } from '../../shared/map.ts';
import { kept } from '../data.tsx';
import { IconButton } from '../Icon.tsx';
import type { Spot, View } from '../explore/address.ts';
import { Credit } from '../explore/Credit.tsx';
import { dayOf, type Range } from '../explore/days.ts';
import type { InterestKey } from '../explore/families.ts';
import type { Idea } from '../explore/ideas.ts';
import type { Interests } from '../explore/interests.ts';
import { favouritesOf } from '../explore/notebook.ts';
import { notebookStore } from '../explore/notebook-store.ts';
import { lookUp, type Area, type Point, type Selection } from '../explore/select.ts';
import { instantText } from '../offline/texts.ts';
import { useIsMaintainer } from '../person.ts';
import { daysAround, happenings } from '../spacetime/days.ts';
import { useHappenings } from '../spacetime/use-happenings.ts';
import { Drawing, type Scene } from './drawing.ts';
import { areaKey, askedStore, choose, chosenStore, enterArea, lastView, NOTHING, slidStore, takeAsked, tiltedStore } from './map-store.ts';
import { Sheet } from './Sheet.tsx';
import { favouritesOnMap, shownOnMap } from './shown.ts';
import { StreetsSource, streetsStore } from './streets.ts';
import { daysIn, exactSpan, numberOf, timedOf } from './timed.ts';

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
  interests: Interests;
  liked: Set<InterestKey>;
  /** About the days, over the top of the map. */
  note: ReactNode;
  onSpot: (spot: Spot) => void;
  onOnlyFavourites: (isOn: boolean) => void;
}

/**
 * The same opportunities as the list, on the streets and the relief of the country. Tilted, what has a date rises to its time.
 * Touching a point lists what is there.
 */
export function MapView({ all, selection, view, center, now, range, interests, liked, note, onSpot, onOnlyFavourites }: Props) {
  const { radius, onlyFavourites, moment } = view;
  const isTilted = tiltedStore.use();
  const chosen = chosenStore.use();
  const settings = { pathname: '/reglages', search: useLocation().search };
  const places = kept.places.use().items ?? NO_PLACES;
  const runsSources = useIsMaintainer();
  const tiles = kept.tiles.use();
  const { checkedAt } = kept.opportunities.use();
  const model = kept.model.use().items?.[0] ?? null;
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
  // While the time slides, one may touch what the dates of the address do not have yet.
  const touched = isTilted ? chosen.ids : null;
  const shown = useMemo(() => {
    const asked = all.filter(({ id }) => id === chosen.asked || touched?.includes(id));
    const seen = { center, range, now };
    return favourites ? favouritesOnMap(favourites, asked, seen) : shownOnMap(selection, asked, seen);
  }, [all, center, chosen.asked, favourites, now, range, selection, touched]);
  const scene = useMemo((): Scene => ({
    pins: shown.map(({ found: { opportunity, rarity }, when }) => ({ opportunity, isDated: rarity > 0, isLater: when !== 'asked' })),
    area: center && { ...center, radius },
    spread: favourites && favourites.map(({ place }) => place),
    chosen: { ids: new Set(chosen.ids), point: chosen.point },
    places,
    tiles: tiles.items ?? NO_TILES,
    tracks,
    model,
    streets,
    // At the opening without network, nothing has failed yet.
    areStreetsMissing: !isSaved && (!isReachable || !isOnline),
  }), [center, chosen, favourites, isOnline, isReachable, isSaved, model, places, radius, shown, streets, tiles.items, tracks]);

  const today = dayOf(now);
  const area = useMemo((): Area => center && { ...center, radius: Infinity }, [center]);
  const ofSelection = useHappenings({ all, selection, area, range, today, interests, liked, isOn: isTilted && !favourites }).events;
  const time = useMemo(() => {
    if (!isTilted) return null;
    const wide = daysAround(range, today);
    const events = favourites ? happenings(
      favourites.map((idea) => lookUp(idea, center, range, now)), favourites.map((idea) => lookUp(idea, center, wide, now)), range, wide,
    ) : ofSelection;
    return { items: events.flatMap((one) => timedOf(one, today)), ids: new Set(events.map(({ found }) => found.opportunity.id)) };
  }, [center, favourites, isTilted, now, ofSelection, range, today]);

  const box = useRef<HTMLDivElement>(null);
  const drawing = useRef<Drawing>(null);
  const over = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!canDraw) return;
    const one = new Drawing(box.current!, {
      onPins: (ids, isKey, at) => {
        flushSync(() => choose({ ids, at }));
        if (isKey) over.current!.querySelector<HTMLElement>('.sheet button')?.focus();
      },
      // A second touch beside the points closes what the first one opened. Tilted, one aims at the time, not at the far ground behind it.
      onPoint: (point) => choose(tiltedStore.get() || over.current!.querySelector('.sheet') ? {} : { point }),
      onMove: setIsAway,
      onTilt: tiltedStore.set,
    });
    drawing.current = one;
    return () => {
      lastView.at = one.viewpoint;
      drawing.current = null;
      one.remove();
      tiltedStore.set(false);
    };
  }, [canDraw]);

  const key = areaKey(view, center);
  useEffect(() => askedStore.subscribe(() => drawing.current?.goHome({ isSmooth: true })), []);
  useEffect(() => drawing.current?.show(scene), [scene]);
  // Not through the page: the time follows the finger on the slider.
  useEffect(() => {
    const show = () => {
      const span = exactSpan(slidStore.get() ?? daysIn(range, today), moment, now);
      drawing.current?.showTime(time && { ...time, today, span, isFromNow: span.from === numberOf(now, today), chosen: scene.chosen.ids });
    };
    show();
    return slidStore.subscribe(show);
  }, [moment, now, range, scene.chosen.ids, time, today]);
  // Newer streets may have replaced the ones this page knows.
  useEffect(() => {
    if (!isReachable) void kept.streets.check();
  }, [isReachable]);
  /** The map has just been put back as it was left. */
  const isBack = useRef(false);
  // Only another area moves the map, never fresher data.
  useEffect(() => {
    const one = drawing.current;
    if (!one) return;
    const asked = takeAsked();
    const isSame = enterArea(key);
    isBack.current = isSame && !asked;
    one.goHome(isSame ? { isTilted: lastView.at === 'tilted area' } : {});
    if (asked) one.goTo(asked, over.current!.offsetHeight);
    else if (!isSame) chosenStore.set(NOTHING);
    else if (typeof lastView.at === 'object') one.viewpoint = lastView.at;
  }, [key]);
  useEffect(() => {
    // The effect above may just have dropped it.
    if (chosen !== chosenStore.get()) return;
    if (isBack.current) {
      isBack.current = false;
      return;
    }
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
            : `${favourites.length} favori${favourites.length > 1 ? 's' : ''}, partout${isTilted ? '' : ' et à toutes les dates'}`}
        </p>
      )}
      <section className="map" aria-label="Carte">
        <div className="canvas" ref={box} />
        {note}
        <div className="over" ref={over}>
          <div className="map-actions">
            <div className="sources-of">
              {checkedAt && <><Link to={settings}>Données du {instantText(checkedAt, now)}</Link><br /></>}
              {streets && <><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap</a>, </>}
              relief LINZ, tracés DOC
              <Credit ideas={all} />
            </div>
            <IconButton icon="star" label="Mes favoris" className="boxed" aria-pressed={onlyFavourites} onClick={() => onOnlyFavourites(!onlyFavourites)} />
            {isAway && <IconButton icon="recenter" label="Recentrer" className="boxed" onClick={() => drawing.current!.goHome({ isSmooth: true })} />}
            {canDraw && <button className="tilts" onClick={() => drawing.current!.tilt(!isTilted)}>{isTilted ? 'À plat' : 'Voir le temps'}</button>}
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
