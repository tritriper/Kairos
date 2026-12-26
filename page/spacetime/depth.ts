import type { Area, Found } from '../explore/select.ts';

/** How far to the back something is drawn, from 0 (front) to 1. */
export interface Depth {
  of: (found: Found) => number;
  /** Lines across the days. */
  lines: { text: string; z: number }[];
}

/** From the south to the north of the country. */
const [SOUTH, NORTH] = [-47.4, -34.3];
const TOWNS: [name: string, lat: number][] = [
  ['Invercargill', -46.41], ['Dunedin', -45.87], ['Queenstown', -45.03], ['Christchurch', -43.53], ['Nelson', -41.27],
  ['Taupō', -38.69], ['Auckland', -36.85],
];

/** The distance from the place; without a place, the latitude, north at the back as on a map. */
export function depthOf(area: Area): Depth {
  if (!area) {
    const z = (lat: number) => (lat - SOUTH) / (NORTH - SOUTH);
    return { of: ({ opportunity }) => z(opportunity.place.lat), lines: TOWNS.map(([text, lat]) => ({ text, z: z(lat) })) };
  }
  const step = stepOf(area.radius);
  const lines = [];
  for (let km = step; km <= area.radius; km += step) lines.push({ text: `${km} km`, z: km / area.radius });
  return { of: ({ km }) => (km ?? 0) / area.radius, lines };
}

/** A round distance between two lines: three to six of them. */
export function stepOf(radius: number): number {
  return [1, 2, 5, 10, 20, 50, 100, 200, 500].find((step) => radius / step <= 6) ?? 500;
}
