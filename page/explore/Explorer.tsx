import { useMemo, useRef, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router';
import { TYPES, type OpportunityType } from '../../shared/vocabulary.ts';
import { useIdeas } from '../data.tsx';
import { Icon, IconButton, type IconName } from '../Icon.tsx';
import { MapView } from '../map/MapView.tsx';
import { OldDataNotice, StatusLink } from '../offline/StatusLink.tsx';
import { useIsMaintainer } from '../person.ts';
import { SpaceTime } from '../spacetime/SpaceTime.tsx';
import { TypeIcon } from '../spacetime/TypeIcon.tsx';
import { RADIUSES, type Display, type Panel, type View } from './address.ts';
import { Credit } from './Credit.tsx';
import { dayOf } from './days.ts';
import { locate, type Here } from './here.ts';
import { Holidays } from './Holidays.tsx';
import { DEFAULT_INTERESTS, isOn, toggle, type Interests } from './interests.ts';
import { everythingStore, interestsStore } from './interests-store.ts';
import { InterestsPanel } from './InterestsPanel.tsx';
import { SHORTCUTS, type Shortcut } from './moment.ts';
import { entryOf, likedKeys } from './notebook.ts';
import { notebookStore } from './notebook-store.ts';
import { RadarIcon } from './Radar.tsx';
import { Row } from './Row.tsx';
import { byDay, countOf, hiddenOf, select, widen, type Area, type Found } from './select.ts';
import { rangeText, typeText } from './texts.ts';
import { useView } from './use-view.ts';
import { WhenPanel } from './WhenPanel.tsx';
import { WherePanel } from './WherePanel.tsx';

const NO_POSITION: Record<Extract<Here, string>, string> = {
  searching: 'Recherche de ta position…',
  refused: 'Position refusée par le téléphone : voici tout le pays.',
  unavailable: 'Position introuvable : voici tout le pays.',
  outside: 'Tu n’es pas en Nouvelle-Zélande : voici tout le pays.',
};

const DISPLAYS: Record<Display, { label: string; icon: IconName }> = {
  list: { label: 'Liste', icon: 'list' },
  horizon: { label: 'Horizon', icon: 'horizon' },
  relief: { label: 'Relief', icon: 'relief' },
  map: { label: 'Carte', icon: 'map' },
};
const ORDERS: Record<View['order'], string> = { interest: 'Intérêt', day: 'Jour' };

/** Home: what there is to do, around a place, during a range. */
export function Explorer() {
  const all = useIdeas();
  const mine = interestsStore.use();
  const notebook = notebookStore.use();
  const runsSources = useIsMaintainer();
  const { view, change, here, center, now, range } = useView();
  const { spot, radius, moment } = view;
  const everything = everythingStore.use();
  const interests = everything ? DEFAULT_INTERESTS : mine;
  const { search } = useLocation();

  const liked = useMemo(() => likedKeys(notebook, all), [notebook, all]);
  const isSearching = spot === 'here' && here === 'searching';
  const isToday = moment === 'aujourd-hui';
  const [selection, wider] = useMemo(() => {
    const area: Area = center && { lat: center.lat, lon: center.lon, radius };
    const asked = { area, range, interests, liked, isToday };
    const found = select(all, asked);
    return [found, widen(all, asked, found, RADIUSES)];
  }, [all, center, radius, range, interests, liked, isToday]);

  const firstDay = dayOf(range.start);
  const isOneDay = firstDay === dayOf(range.end);
  const dated = view.order === 'day' ? selection.dated.toSorted(byDay(range)) : selection.dated;
  const types = (Object.keys(TYPES) as OpportunityType[]).filter((type) => selection.counts.has(type));
  const total = countOf(selection);
  const hidden = hiddenOf(selection);
  const place = center ? (spot === 'here' ? 'Autour de moi' : (spot as { name: string }).name) : 'Nouvelle-Zélande';

  const titleButton = useRef<HTMLButtonElement>(null);
  // The title stays in sight while the list scrolls: its panel and the new list start at the top.
  const changeFromTitle = (part: Partial<View>, options?: { replace: boolean }) => {
    change(part, options);
    titleButton.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  };
  const toggler = (panel: Panel) => ({
    'aria-expanded': view.panel === panel,
    onClick: () => change({ panel: view.panel === panel ? null : panel }),
  });

  // What is touched must be seen at once: it ends « Tout ».
  const setInterests = (changed: Interests) => {
    if (changed !== mine) interestsStore.set(changed);
    everythingStore.set(false);
  };
  // With « Tout », each type is shown as on: touching one turns it off, even if it already was.
  const toggleType = (type: OpportunityType) => setInterests(everything && !isOn(mine, type) ? mine : toggle(mine, type));

  const { display } = view;
  const isList = display === 'list';
  /** The favourites leave aside the types and the interests: so does the page. */
  const isOnFavourites = display === 'map' && view.onlyFavourites;
  const show = (chosen: Display) => {
    change({ display: chosen });
    window.scrollTo(0, 0);
  };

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
            className="opens"
            aria-expanded={view.panel === 'where'}
            onClick={() => changeFromTitle({ panel: view.panel === 'where' ? null : 'where' })}
          >
            <span>{place}</span>{center && <small>{radius} km</small>}
          </button>
        </h1>
        {/* When only the moment differs, « Aujourd’hui » is just below. */}
        {spot !== 'here' && (
          <IconButton
            icon="locate" label="Ici, aujourd’hui"
            onClick={() => changeFromTitle({ spot: 'here', moment: 'aujourd-hui', panel: null })}
          />
        )}
        <Link className="icon-button" to={{ pathname: '/carnet', search }} aria-label="Carnet" title="Carnet"><Icon name="notebook" /></Link>
        <Link className="icon-button" to={{ pathname: '/reglages', search }} aria-label="Réglages" title="Réglages"><Icon name="settings" /></Link>
      </header>
      <main className="explorer">
        {view.panel === 'where' && (
          <WherePanel
            spot={spot}
            radius={radius}
            onSpot={(chosen) => changeFromTitle({ spot: chosen, panel: null }, { replace: true })}
            onRadius={(km) => change({ radius: km }, { replace: true })}
          />
        )}
        <nav className="tabs" aria-label="Quand">
          {Object.entries(SHORTCUTS).map(([key, label]) => (
            <button key={key} aria-pressed={moment === key} onClick={() => change({ moment: key as Shortcut, panel: view.panel === 'when' ? null : view.panel })}>{label}</button>
          ))}
          <button className="opens" aria-label="Dates" title="Dates" aria-pressed={typeof moment !== 'string'} {...toggler('when')}><Icon name="calendar" /></button>
        </nav>
        {view.panel === 'when' && (
          <WhenPanel moment={moment} now={now} onChange={(dates) => change({ moment: dates }, { replace: true })} />
        )}
        <OldDataNotice now={now} />
        {spot === 'here' && typeof here === 'string' && (
          <p className="notice" role="status">
            {NO_POSITION[here]}
            {!isSearching && <IconButton icon="refresh" label="Réessayer" onClick={() => locate()} />}
          </p>
        )}
        {(!isSearching || isOnFavourites) && (
          <>
            {!isOnFavourites && (
              <div className="summary-row">
                <div className="types" role="group" aria-label={`${total} idées, par type`}>
                  {types.map((type) => {
                    const count = selection.counts.get(type)!;
                    return (
                      <button key={type} aria-pressed={isOn(interests, type)} onClick={() => toggleType(type)}>
                        <b>{count}<TypeIcon type={type} /></b> {typeText(type, count)}
                      </button>
                    );
                  })}
                </div>
                <button
                  className="open-interests"
                  {...toggler('interests')}
                >
                  <RadarIcon interests={interests} />
                  {view.panel === 'interests' ? 'Fermer' : everything ? 'Tout' : 'Intérêts'}
                </button>
              </div>
            )}
            {view.panel === 'interests' && !isOnFavourites && (
              <InterestsPanel interests={mine} onChange={setInterests} everything={everything} onEverything={everythingStore.set} />
            )}
            {!isOnFavourites && <Holidays range={range} center={center} now={now} />}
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
            {display === 'map' && (
              <MapView
                all={all} selection={selection} view={view} center={center} now={now} range={range}
                onSpot={(chosen) => change({ spot: chosen, panel: null })}
                onOnlyFavourites={(onlyFavourites) => change({ onlyFavourites }, { replace: true })}
              />
            )}
            {(display === 'horizon' || display === 'relief') && (
              <SpaceTime
                kind={display} all={all} selection={selection} view={view} center={center} now={now} range={range}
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
        <Credit ideas={all} />
        <nav className="tabs displays" aria-label="Vue">
          {(Object.keys(DISPLAYS) as Display[]).map((key) => (
            <button key={key} aria-pressed={display === key} onClick={() => show(key)}>
              <Icon name={DISPLAYS[key].icon} />{DISPLAYS[key].label}
            </button>
          ))}
        </nav>
      </main>
    </>
  );
}
