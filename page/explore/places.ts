import { api } from '../api.ts';
import { placeSearch, type PlaceSearch } from './place-search.ts';

let loading: Promise<PlaceSearch> | null = null;

/** The official place names, ready to search. Loaded once, when first needed; a failure is tried again. */
export function loadPlaces(): Promise<PlaceSearch> {
  loading ??= api.places().then(placeSearch).catch((error: unknown) => {
    loading = null;
    throw error;
  });
  return loading;
}
