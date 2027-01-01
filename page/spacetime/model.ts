import type { Model } from '../../shared/map.ts';
import type { Point } from '../explore/select.ts';

/** East, north, up. One unit is 10 km on the ground. */
export type Position = [x: number, y: number, z: number];

/** A position on the flat ground of the model. */
export function toModel({ lat, lon }: Point): Position {
  const east = (lon < 0 ? lon + 360 : lon) - 172.6;
  return [east * 11.132 * Math.cos((lat * Math.PI) / 180), (lat + 41.2) * 11.057, 0];
}

export const vertexOf = ({ vertices }: Model, index: number): Position =>
  [vertices[index * 3]!, vertices[index * 3 + 1]!, vertices[index * 3 + 2]!];

/** Back from the flat ground of the model. */
export function toPoint([x, y]: Position): Point {
  const lat = y / 11.057 - 41.2;
  const lon = x / (11.132 * Math.cos((lat * Math.PI) / 180)) + 172.6;
  return { lat, lon: lon > 180 ? lon - 360 : lon };
}

/** Where the web maps put a point: 0 to 1 from west to east, and from north to south. */
const onWebMap = (lat: number, lon: number) =>
  [(lon + 180) / 360, (1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2] as const;

/** Where `toModel` has its origin, and the size of one unit there, on a web map. */
export const WEB_ORIGIN = onWebMap(-41.2, 172.6);
const ORIGIN_COS = Math.cos((-41.2 * Math.PI) / 180);
export const WEB_UNIT = 1 / (4007.5 * ORIGIN_COS);

/** The same position on a web map, still in units of 10 km from the same origin. Such a map swells away from the equator. */
export function toWebMap(position: Position): Position {
  const { lat, lon } = toPoint(position);
  const [x, y] = onWebMap(lat, lon < 0 ? lon + 360 : lon);
  const swell = ORIGIN_COS / Math.cos((lat * Math.PI) / 180);
  return [(x - WEB_ORIGIN[0]) / WEB_UNIT, (WEB_ORIGIN[1] - y) / WEB_UNIT, position[2] * swell];
}
