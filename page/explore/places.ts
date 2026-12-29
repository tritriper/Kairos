import type { PlaceName } from '../../shared/place-name.ts';
import { kept } from '../data.tsx';
import { placeSearch, type PlaceSearch } from './place-search.ts';

let ready: { names: PlaceName[]; search: PlaceSearch } | null = null;

/** The official place names, ready to search. Prepared when first needed, and again when they change. */
export async function loadPlaces(): Promise<PlaceSearch> {
  if (!kept.places.get().items) await kept.places.load();
  const names = kept.places.get().items!;
  if (ready?.names !== names) ready = { names, search: placeSearch(names) };
  return ready.search;
}
