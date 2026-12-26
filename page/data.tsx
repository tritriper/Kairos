import { useEffect } from 'react';
import { Navigate, Outlet, redirect, useRevalidator, useRouteError } from 'react-router';
import type { Opportunity } from '../shared/opportunity.ts';
import { ApiError } from './api.ts';
import { Kept } from './offline/kept.ts';
import { lookForNewPage, protectStorage } from './offline/phone.ts';

/** Coming back to the page asks the server again after this long. */
const FRESH_MS = 5 * 60_000;

export const kept = new Kept<Opportunity>('/opportunities');

/** Loads the opportunities once for all the screens that explore them. */
export const dataRoute = {
  loader: async () => {
    try {
      await kept.load();
      return null;
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) throw redirect('/code');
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
export const useOpportunities = () => kept.use().items ?? NONE;

/** Asks for fresher data and a fresher page when the phone comes back to them, or finds a network. */
function Data() {
  const { items } = kept.use();
  useEffect(() => {
    void protectStorage();
    const reconnect = () => {
      void kept.checkAgain();
      lookForNewPage();
    };
    const comeBack = () => {
      const { checkedAt } = kept.get();
      const isOld = checkedAt === null || Date.now() - Date.parse(checkedAt) > FRESH_MS;
      if (document.visibilityState !== 'visible' || !isOld) return;
      void kept.check();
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
