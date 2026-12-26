import { useMemo, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router';
import { TYPES, type OpportunityType } from '../../shared/vocabulary.ts';
import { useOpportunities } from '../data.tsx';
import { createSavedStore } from '../store.ts';
import { useNow } from '../use-now.ts';
import { readView, writeView, type View } from './address.ts';
import { dayOf } from './days.ts';
import { locate, useHere, type Here } from './here.ts';
import { isOn, readInterests, toggle } from './interests.ts';
import { InterestsPanel } from './InterestsPanel.tsx';
import { rangeOf, SHORTCUTS, type Shortcut } from './moment.ts';
import { RadarIcon } from './Radar.tsx';
import { Row } from './Row.tsx';
import { byDay, select, type Area, type Found } from './select.ts';
import { rangeText, typeText } from './texts.ts';

const interestsStore = createSavedStore('kairos.interests', readInterests);

const NO_POSITION: Record<Extract<Here, string>, string> = {
  searching: 'Recherche de ta position…',
  refused: 'Position refusée par le téléphone : voici tout le pays.',
  unavailable: 'Position introuvable : voici tout le pays.',
  outside: 'Tu n’es pas en Nouvelle-Zélande : voici tout le pays.',
};

const ORDERS: Record<View['order'], string> = { interest: 'Intérêt', day: 'Jour' };

/** Home: what there is to do, around a place, during a range. */
export function Explorer() {
  const all = useOpportunities();
  const now = useNow();
  const interests = interestsStore.use();
  const [params, setParams] = useSearchParams();
  const view = useMemo(() => readView(params), [params]);
  const here = useHere(view.spot === 'here');

  const change = (part: Partial<View>, options?: { replace: boolean }) =>
    setParams(writeView({ ...view, ...part }), { preventScrollReset: true, ...options });

  const { spot, radius, moment } = view;
  const isSearching = spot === 'here' && here === 'searching';
  const center = spot === 'here' ? (typeof here === 'string' ? null : here) : spot === 'country' ? null : spot;
  const range = useMemo(() => rangeOf(moment, now), [moment, now]);
  const isToday = moment === 'aujourd-hui';
  const selection = useMemo(() => {
    const area: Area = center && { lat: center.lat, lon: center.lon, radius };
    return select(all, { area, range, interests, isToday });
  }, [all, center, radius, range, interests, isToday]);

  const firstDay = dayOf(range.start);
  const isOneDay = firstDay === dayOf(range.end);
  const dated = view.order === 'day' ? selection.dated.toSorted(byDay(range)) : selection.dated;
  const types = (Object.keys(TYPES) as OpportunityType[]).filter((type) => selection.counts.has(type));
  const total = selection.dated.length + selection.always.length + selection.sleep.length;
  const hidden = selection.hiddenByTags + [...selection.counts.values()].reduce((sum, count) => sum + count, 0) - total;
  const place = center ? (spot === 'here' ? 'Autour de moi' : (spot as { name: string }).name) : 'Nouvelle-Zélande';
  const isElsewhere = spot !== 'here' || !isToday;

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
            <Row key={found.opportunity.id} found={found} isOneDay={isOneDay} firstDay={firstDay} />
          ))}
        </ol>
      </section>
    );

  return (
    <>
      <header className="bar">
        <h1>{place}{center && <small>{radius} km</small>}</h1>
        {isElsewhere && (
          <button className="link" onClick={() => change({ spot: 'here', moment: 'aujourd-hui' })}>Ici, aujourd’hui</button>
        )}
      </header>
      <main className="explorer">
        <nav className="tabs" aria-label="Quand">
          {Object.entries(SHORTCUTS).map(([key, label]) => (
            <button key={key} aria-pressed={moment === key} onClick={() => change({ moment: key as Shortcut })}>{label}</button>
          ))}
        </nav>
        {spot === 'here' && typeof here === 'string' && (
          <p className="notice" role="status">
            {NO_POSITION[here]}
            {!isSearching && <button className="link" onClick={() => locate()}>Réessayer</button>}
          </p>
        )}
        {!isSearching && (
          <>
            <div className="summary-row">
              <div className="types" role="group" aria-label={`${total} idées, par type`}>
                {types.map((type) => {
                  const count = selection.counts.get(type)!;
                  return (
                    <button key={type} aria-pressed={isOn(interests, type)} onClick={() => interestsStore.set(toggle(interests, type))}>
                      <b>{count}</b> {typeText(type, count)}
                    </button>
                  );
                })}
              </div>
              <button
                className="open-interests"
                aria-expanded={view.panel === 'interests'}
                onClick={() => change({ panel: view.panel ? null : 'interests' })}
              >
                <RadarIcon interests={interests} />
                {view.panel ? 'Fermer' : 'Intérêts'}
              </button>
            </div>
            {view.panel === 'interests' && (
              <InterestsPanel interests={interests} onChange={interestsStore.set} />
            )}
            {list(rangeText(range, now), dated, !isOneDay && orders)}
            {list('Toujours là', selection.always)}
            {list('Où dormir', selection.sleep)}
            {list('Trop tard aujourd’hui, pour demain', selection.tomorrow)}
            {total === 0 && (
              <p className="notice">
                {all.length === 0 ? 'Aucune donnée pour l’instant : active une source ou importe un fichier.'
                  : hidden > 0 ? `Tout ce qui est possible ici est coupé par tes réglages (${hidden}).`
                  : 'Rien de connu ici pour ce moment.'}
              </p>
            )}
          </>
        )}
        <footer>
          {all.length.toLocaleString('fr')} fiches dans tout le pays <Link to="/sources">Sources</Link>
        </footer>
      </main>
    </>
  );
}
