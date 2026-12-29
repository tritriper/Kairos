import type { Opportunity } from '../../shared/opportunity.ts';

/** Google Maps at the exact point, or a search by name when only the town is known. */
export function mapsUrl({ name, place }: Pick<Opportunity, 'name' | 'place'>): string {
  const query = place.exact ? `${place.lat},${place.lon}` : `${name}, ${place.name}, New Zealand`;
  return `https://www.google.com/maps/search/?${new URLSearchParams({ api: '1', query })}`;
}

/** Lets the phone offer its other map apps, such as Organic Maps, which guide on foot without network. */
export function geoUrl({ name, place: { lat, lon } }: Pick<Opportunity, 'name' | 'place'>): string {
  return `geo:${lat},${lon}?q=${lat},${lon}(${encodeURIComponent(name)})`;
}
