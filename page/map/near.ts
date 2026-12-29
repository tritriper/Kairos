import type { PlaceName } from '../../shared/place-name.ts';
import { distance, type Point } from '../explore/select.ts';

/** Closer than this, the point is the place itself. */
const SAME_KM = 1;
/** Further than this, a name would mislead. */
const FAR_KM = 40;

/** A name for any point of the map: « Taupō », « Près de Taupō ». */
export function nameOf(point: Point, places: PlaceName[]): string {
  let best: PlaceName | null = null;
  let bestKm = FAR_KM;
  for (const place of places) {
    if (place.isFormer) continue;
    const km = distance(point, place);
    if (km < bestKm) [best, bestKm] = [place, km];
  }
  if (!best) return 'Point choisi';
  return bestKm < SAME_KM ? best.name : `Près de ${best.name}`;
}
