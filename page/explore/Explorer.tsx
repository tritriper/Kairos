import { useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router';
import { TYPES, type OpportunityType } from '../../shared/vocabulary.ts';
import { useIdeas } from '../data.tsx';
import { Icon, IconButton, type IconName } from '../Icon.tsx';
import { askedStore, tiltedStore } from '../map/map-store.ts';
import { MapView } from '../map/MapView.tsx';
import { OldDataNotice, StatusLink } from '../offline/StatusLink.tsx';
import { useIsMaintainer } from '../person.ts';
import { Horizon } from '../spacetime/Horizon.tsx';
import { RADIUSES, type Display, type Panel, type Spot, type View } from './address.ts';
import { Credit } from './Credit.tsx';
import { dayOf } from './days.ts';
import { Drop } from './Drop.tsx';
import { locate, type Here } from './here.ts';
import { Holidays } from './Holidays.tsx';
import { DEFAULT_INTERESTS, isOn, toggle, type Interests } from './interests.ts';
import { everythingStore, interestsStore } from './interests-store.ts';
import { InterestsPanel, Legend } from './InterestsPanel.tsx';
import { entryOf, favouritesOf, likedKeys } from './notebook.ts';
import { notebookStore } from './notebook-store.ts';
import { RadarIcon } from './Radar.tsx';
import { Row } from './Row.tsx';
import { byDay, countOf, hiddenOf, select, widen, type Area, type Found } from './select.ts';
import { rangeText } from './texts.ts';
import { useView } from './use-view.ts';
import { WhenBar } from './WhenBar.tsx';
import { WherePanel } from './WherePanel.tsx';

const NO_POSITION: Record<Extract<Here, string>, string> = {
  searching: 'Recherche de ta position…',
  refused: 'Position refusée par le téléphone : voici tout le pays.',
  unavailable: 'Position introuvable : voici tout le pays.',
  outside: 'Tu n’es pas en Nouvelle-Zélande : voici tout le pays.',
};

const DISPLAYS: Record<Display, { label: string; icon: IconName }> = {
  map: { label: 'Carte', icon: 'map' },
  horizon: { label: 'Horizon', icon: 'horizon' },
  list: { label: 'Liste', icon: 'list' },
};
const TYPE_KEYS = Object.keys(TYPES) as OpportunityType[];
const ORDERS: Record<View['order'], string> = { interest: 'Intérêt', day: 'Jour' };

/** Home: what there is to do, around a place, during a range. */
export function Explorer() {
  const all = useIdeas();
  const mine = interestsStore.use();
  const notebook = notebookStore.use();
  const runsSources = useIsMaintainer();
  const { view, change, open, here, center, now, range } = useView();
  const { spot, radius, moment, display } = view;
  const isMap = display === 'map';
  const everything = everythingStore.use();
  const interests = everything ? DEFAULT_INTERESTS : mine;
  const { search } = useLocation();

  const liked = useMemo(() => likedKeys(notebook, all), [notebook, all]);
  const isSearching = spot === 'here' && here === 'searching';
  const isToday = moment === 'aujourd-hui';
  const [selection, wider] = useMemo(() => {
    // One goes anywhere on the map: nothing is left out of it, and the place is only where it opens.
    const area: Area = center && { lat: center.lat, lon: center.lon, radius: isMap ? Infinity : radius };
    const asked = { area, range, interests, liked, isToday };
    const found = select(all, asked);
    return [found, widen(all, asked, found, RADIUSES)];
  }, [all, center, isMap, radius, range, interests, liked, isToday]);

  const firstDay = dayOf(range.start);
  const isOneDay = firstDay === dayOf(range.end);
  const dated = view.order === 'day' ? selection.dated.toSorted(byDay(range)) : selection.dated;
  const types = TYPE_KEYS.filter((type) => selection.counts.has(type));
  const total = countOf(selection);
  const hidden = hiddenOf(selection);
  const place = center ? (spot === 'here' ? 'Autour de moi' : (spot as { name: string }).name) : 'Nouvelle-Zélande';

  const titleButton = useRef<HTMLButtonElement>(null);
  // The title stays in sight while the list scrolls: the new list starts at the top.
  const changeFromTitle = (part: Partial<View>, options?: { replace: boolean }) => {
    change(part, options);
    titleButton.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  };
  /** Said on the map only to who asks: it shows the whole country anyway. */
  const [hasAskedHere, setHasAskedHere] = useState(false);
  const goTo = (chosen: Spot, part: Partial<View> = {}, options?: { replace: boolean }) => {
    changeFromTitle({ spot: chosen, panel: null, ...part }, options);
    setHasAskedHere(chosen === 'here');
    askedStore.set(askedStore.get() + 1);
  };
  const toggler = (panel: Panel) => ({
    'aria-expanded': view.panel === panel,
    onClick: () => open(view.panel === panel ? null : panel),
  });

  // What is touched must be seen at once: it ends « Tout ».
  const setInterests = (changed: Interests) => {
    if (changed !== mine) interestsStore.set(changed);
    everythingStore.set(false);
  };
  // With « Tout », each type is shown as on: touching one turns it off, even if it already was.
  const toggleType = (type: OpportunityType) => setInterests(everything && !isOn(mine, type) ? mine : toggle(mine, type));

  const isTilted = tiltedStore.use();
  const isList = display === 'list';
  /** The favourites leave aside the types and the interests: so does the page. */
  const isOnFavourites = isMap && view.onlyFavourites;
  const favourites = isOnFavourites ? favouritesOf(notebook, all) : [];
  const show = (chosen: Display) => {
    change({ display: chosen });
    window.scrollTo(0, 0);
  };

  const close = () => open(null);
  const holidays = <Holidays range={range} center={center} now={now} />;
  const orders = (
    <div className="tabs" role="group" aria-label="Ordre">
      {Object.entries(ORDERS).map(([key, label]) => (
        <button key={key} aria-pressed={view.order === key} onClick={() => change({ order: key as View['order'] }, { replace: true })}>
          {label}
        </button>
      ))}
    </div>
  );
  const list = (title: string, items: Found[], choice?: ReactNode) =>
    items.length > 0 && (
      <section>
        <div className="heading"><h2>{title} <span>{items.length}</span></h2>{choice}</div>
        <ol className="list">
          {items.map((found) => (
            <Row
              key={found.opportunity.id}
              found={found}
              entry={entryOf(notebook, found.opportunity)}
              isOneDay={isOneDay}
              firstDay={firstDay}
            />
          ))}
        </ol>
      </section>
    );

  return (
    <>
      <header className="bar">
        <h1>
          <button
            ref={titleButton}
            className="search"
            {...toggler('where')}
          >
            <Icon name="search" />
            {/* The map shows where it is. */}
            {isMap ? <span>Chercher un lieu</span> : <><span>{place}</span>{center && <small>{radius} km</small>}</>}
          </button>
        </h1>
        <button className="icon-button" aria-label="Intérêts et légende" title="Intérêts et légende" {...toggler('interests')}>
          <RadarIcon interests={interests} />
        </button>
        {(spot !== 'here' || !isToday) && (
          <IconButton
            icon="locate" label="Ici, aujourd’hui"
            onClick={() => goTo('here', { moment: 'aujourd-hui' }, { replace: view.panel !== null })}
          />
        )}
        <Link className="icon-button" to={{ pathname: '/carnet', search }} aria-label="Carnet" title="Carnet"><Icon name="notebook" /></Link>
        <Link className="icon-button" to={{ pathname: '/reglages', search }} aria-label="Réglages" title="Réglages"><Icon name="settings" /></Link>
      </header>
      <main className="explorer">
        {view.panel === 'where' && (
          <Drop onClose={close}>
            <WherePanel
              spot={spot}
              radius={isMap ? null : radius}
              onSpot={(chosen) => goTo(chosen, {}, { replace: true })}
              onRadius={(km) => change({ radius: km }, { replace: true })}
            />
          </Drop>
        )}
        {view.panel === 'interests' && (
          <Drop onClose={close}>
            {isMap && (
              <button className="only" aria-pressed={isOnFavourites} onClick={() => changeFromTitle({ onlyFavourites: !isOnFavourites, panel: null }, { replace: true })}>
                <Icon name="star" />Seulement mes favoris
              </button>
            )}
            {isOnFavourites ? <Legend types={TYPE_KEYS.filter((type) => favourites.some((one) => one.type === type))} /> : (
              <InterestsPanel
                interests={mine} onChange={setInterests} everything={everything} onEverything={everythingStore.set}
                types={types} onType={toggleType}
              />
            )}
          </Drop>
        )}
        <OldDataNotice now={now} />
        {spot === 'here' && typeof here === 'string' && !(isMap && here === 'outside' && !hasAskedHere) && (
          <p className="notice" role="status">
            {NO_POSITION[here]}
            {!isSearching && <IconButton icon="refresh" label="Réessayer" onClick={() => locate()} />}
          </p>
        )}
        {(!isSearching || isOnFavourites) && (
          <>
            {!isMap && holidays}
            {total === 0 && !isOnFavourites && (
              <p className="notice">
                {all.length === 0 ? <span>Aucune donnée pour l’instant. {runsSources && <Link to="/sources">Active une source ou importe un fichier</Link>}</span>
                  : hidden > 0 ? `Tout ce qui est possible ici est coupé par tes réglages (${hidden}).`
                  : 'Rien de connu ici pour ce moment.'}
                {hidden > 0 && <button className="link" onClick={() => everythingStore.set(true)}>Tout voir</button>}
                {wider && (
                  <button className="link" onClick={() => changeFromTitle(wider.radius === null ? { spot: 'country' } : { radius: wider.radius })}>
                    Voir {wider.radius === null ? 'tout le pays' : `à ${wider.radius} km`} ({wider.count.toLocaleString('fr')})
                  </button>
                )}
              </p>
            )}
            {isMap && (
              <MapView
                all={all} selection={selection} view={view} center={center} now={now} range={range}
                interests={interests} liked={liked} note={!isOnFavourites && holidays}
                onSpot={(chosen) => change({ spot: chosen, panel: null })}
                onEverything={() => changeFromTitle({ onlyFavourites: false }, { replace: true })}
              />
            )}
            {display === 'horizon' && (
              <Horizon
                all={all} selection={selection} view={view} center={center} now={now} range={range}
                interests={interests} liked={liked} onChange={change}
              />
            )}
            {isList && (
              <>
                {dated.length > 0 ? list(rangeText(range, now), dated, !isOneDay && orders) : (
                  <div className="heading"><h2>{rangeText(range, now)} <span>rien de daté</span></h2></div>
                )}
                {list('Toujours là', selection.always)}
                {list('Où dormir', selection.sleep)}
                {list('Trop tard aujourd’hui, pour demain', selection.tomorrow)}
              </>
            )}
          </>
        )}
        {isList && (
          <footer>
            <StatusLink now={now} />
            {all.length.toLocaleString('fr')} fiches dans tout le pays
          </footer>
        )}
        {!isMap && <Credit ideas={all} />}
        <div className="foot">
          {/* Another place starts afresh: the time no longer plays. */}
          <WhenBar
            key={typeof spot === 'string' ? spot : `${spot.lat},${spot.lon}`}
            moment={moment} range={range} now={now} isOpen={view.panel === 'when'} isTilted={isTilted}
            onOpen={(isOpen) => open(isOpen ? 'when' : null)}
            onChange={(chosen, isDone) => change({ moment: chosen, ...(!isDone ? { panel: 'when' } : view.panel === 'when' ? { panel: null } : {}) }, { replace: true })}
          />
          <nav className="tabs displays" aria-label="Vue">
            {(Object.keys(DISPLAYS) as Display[]).map((key) => (
              <button key={key} aria-pressed={display === key} onClick={() => show(key)}>
                <Icon name={DISPLAYS[key].icon} />{DISPLAYS[key].label}
              </button>
            ))}
          </nav>
        </div>
      </main>
    </>
  );
}
