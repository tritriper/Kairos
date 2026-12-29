import { useEffect } from 'react';
import { Navigate, Outlet, redirect, useRevalidator, useRouteError } from 'react-router';
import type { Model, Tile, Track } from '../shared/map.ts';
import type { Opportunity } from '../shared/opportunity.ts';
import type { PlaceName } from '../shared/place-name.ts';
import type { StreetsFile } from '../shared/streets.ts';
import { ApiError, isRefused } from './api.ts';
import { toIdeas, type Idea } from './explore/ideas.ts';
import { Kept } from './offline/kept.ts';
import { forgetStreets, openStreets } from './map/streets.ts';
import { lookForNewPage, protectStorage } from './offline/phone.ts';

/** Coming back to the page asks the server again after this long. */
const FRESH_MS = 5 * 60_000;
/** The relief weighs about ten times the rest. */
const TILES_TIMEOUT_MS = 20 * 60_000;

/** Everything the page needs from the server, kept on the phone. */
export const kept = {
  opportunities: new Kept<Opportunity>('/opportunities'),
  places: new Kept<PlaceName>('/places'),
  tracks: new Kept<Track>('/map/tracks'),
  model: new Kept<Model>('/map/model'),
  tiles: new Kept<Tile>('/map/tiles', { timeoutMs: TILES_TIMEOUT_MS }),
  /** Which streets the server has, at most one. The file itself: see map/streets.ts. */
  streets: new Kept<StreetsFile>('/map/streets/file', { canEmpty: true }),
};
const all = Object.values(kept);
export const checkAll = () => Promise.all(all.map((one) => one.check()));
export const forgetAll = () => Promise.all([...all.map((one) => one.forget()), forgetStreets()]);

// A refused code erases the streets like the rest.
kept.streets.subscribe(() => {
  if (isRefused(kept.streets.get().failure) && !kept.streets.get().isChecking) void forgetStreets();
});

/** Loads the opportunities once for all the screens that explore them. */
export const dataRoute = {
  loader: async () => {
    try {
      await kept.opportunities.load();
      void openStreets();
      // Not awaited: the list does without them, but they must be there before the network goes.
      for (const one of [kept.places, kept.tracks, kept.model, kept.tiles, kept.streets]) void one.load().catch(() => undefined);
      return null;
    } catch (error) {
      if (isRefused(error)) throw redirect('/code');
      throw error;
    }
  },
  // The address changes at each touch: the data does not.
  shouldRevalidate: ({ defaultShouldRevalidate, currentUrl, nextUrl }: {
    defaultShouldRevalidate: boolean; currentUrl: URL; nextUrl: URL;
  }) => defaultShouldRevalidate && currentUrl.href === nextUrl.href,
  Component: Data,
  HydrateFallback: () => <p className="notice">Chargement…</p>,
  ErrorBoundary: DataError,
};

const NONE: Opportunity[] = [];
/** What the phone keeps, source by source. */
export const useOpportunities = () => kept.opportunities.use().items ?? NONE;

/** The same, with each event once. Worked out again only when the data changes. */
export const useIdeas = () => ideasOf(useOpportunities());

const known = new WeakMap<Opportunity[], Idea[]>();
function ideasOf(items: Opportunity[]): Idea[] {
  const ideas = known.get(items) ?? toIdeas(items);
  known.set(items, ideas);
  return ideas;
}

/** Asks for fresher data and a fresher page when the phone comes back to them, or finds a network. */
function Data() {
  const { items } = kept.opportunities.use();
  useEffect(() => {
    void protectStorage();
    const reconnect = () => {
      for (const one of all) void one.checkAgain();
      lookForNewPage();
    };
    const comeBack = () => {
      const { checkedAt } = kept.opportunities.get();
      const isOld = checkedAt === null || Date.now() - Date.parse(checkedAt) > FRESH_MS;
      if (document.visibilityState !== 'visible' || !isOld) return;
      void checkAll();
      lookForNewPage();
    };
    window.addEventListener('online', reconnect);
    document.addEventListener('visibilitychange', comeBack);
    return () => {
      window.removeEventListener('online', reconnect);
      document.removeEventListener('visibilitychange', comeBack);
    };
  }, []);
  // The code was refused while the page was open: the copy is gone.
  return items ? <Outlet /> : <Navigate to="/code" replace />;
}

function DataError() {
  const error = useRouteError();
  const { revalidate, state } = useRevalidator();
  return (
    <main className="notice">
      <p className="warn" role="alert">{error instanceof ApiError ? error.message : 'La page a rencontré une erreur.'}</p>
      <button className="button" disabled={state === 'loading'} onClick={() => void revalidate()}>Réessayer</button>
    </main>
  );
}
