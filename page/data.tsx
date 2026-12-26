import { redirect, useRevalidator, useRouteError, useRouteLoaderData } from 'react-router';
import type { Opportunity } from '../shared/opportunity.ts';
import { api, ApiError } from './api.ts';

const ROUTE = 'data';

/** Loads the opportunities once for all the screens that explore them. */
export const dataRoute = {
  id: ROUTE,
  loader: async () => {
    try {
      return await api.opportunities();
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) throw redirect('/code');
      throw error;
    }
  },
  // The address changes at each touch: the data does not.
  shouldRevalidate: ({ defaultShouldRevalidate, currentUrl, nextUrl }: {
    defaultShouldRevalidate: boolean; currentUrl: URL; nextUrl: URL;
  }) => defaultShouldRevalidate && currentUrl.href === nextUrl.href,
  HydrateFallback: () => <p className="notice">Chargement…</p>,
  ErrorBoundary: DataError,
};

export const useOpportunities = () => useRouteLoaderData(ROUTE) as Opportunity[];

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
