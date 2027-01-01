import type { Model } from '../../shared/map.ts';
import type { Area, Point } from '../explore/select.ts';
import type { Pixel } from '../map/groups.ts';
import type { Viewpoint } from '../map/map-store.ts';

/** East, north, up. One unit is 10 km on the ground. */
export type Position = [x: number, y: number, z: number];

/** A position on the flat ground of the model. */
export function toModel({ lat, lon }: Point): Position {
  const east = (lon < 0 ? lon + 360 : lon) - 172.6;
  return [east * 11.132 * Math.cos((lat * Math.PI) / 180), (lat + 41.2) * 11.057, 0];
}

export const vertexOf = ({ vertices }: Model, index: number): Position =>
  [vertices[index * 3]!, vertices[index * 3 + 1]!, vertices[index * 3 + 2]!];

const CELL = 2;

/** Finds the height of the ground at any position; 0 at sea. */
export function heightFinder(model: Model): HeightAt {
  const cells = new Map<string, [Position, Position, Position][]>();
  for (let index = 0; index < model.faces.length; index += 4) {
    const face = [0, 1, 2].map((corner) => vertexOf(model, model.faces[index + corner]!)) as [Position, Position, Position];
    const range = (axis: 0 | 1) => {
      const values = face.map((corner) => corner[axis]);
      return [Math.floor(Math.min(...values) / CELL), Math.floor(Math.max(...values) / CELL)] as const;
    };
    const [[left, right], [bottom, top]] = [range(0), range(1)];
    for (let x = left; x <= right; x += 1) {
      for (let y = bottom; y <= top; y += 1) cells.set(`${x} ${y}`, [...(cells.get(`${x} ${y}`) ?? []), face]);
    }
  }
  return (x, y) => {
    for (const [a, b, c] of cells.get(`${Math.floor(x / CELL)} ${Math.floor(y / CELL)}`) ?? []) {
      const area = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]);
      const u = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (y - c[1])) / area;
      const v = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (y - c[1])) / area;
      if (Math.min(u, v, 1 - u - v) >= -1e-6) return u * a[2] + v * b[2] + (1 - u - v) * c[2];
    }
    return 0;
  };
}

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

/** Pixels for one unit, at zoom 0 of the web maps on the equator: the turn of the Earth is 512 pixels. */
const WORLD_SCALE = 512 / 4007.5;

/** Pixels for one unit when a web map is at this zoom. Such a map swells away from the equator. */
export const scaleOf = ({ center, zoom }: Viewpoint) => (WORLD_SCALE * 2 ** zoom) / Math.cos((center.lat * Math.PI) / 180);
export const zoomOf = (scale: number, { lat }: Point) => Math.log2((scale * Math.cos((lat * Math.PI) / 180)) / WORLD_SCALE);

/** From the country in the middle of the sea to a few kilometres: closer, only one facet would fill the screen. */
const [MIN_SCALE, MAX_SCALE] = [1.5, 600];
/** Around the country and its islands. */
const [WEST, EAST, SOUTH, NORTH] = [-80, 110, -100, 110];

/** How the model is looked at. */
export interface Camera {
  /** In radians: around the vertical, then above the ground. */
  turn: number;
  tilt: number;
  /** What is in the middle of the screen. */
  at: Position;
  /** Pixels for one unit. */
  scale: number;
}

export const STRAIGHT = { turn: 0, tilt: 0.85 };

export interface Size {
  width: number;
  height: number;
}

export type HeightAt = (x: number, y: number) => number;

/** The whole area on the screen, or the whole country. */
export function whole({ width, height }: Size, area: Area, heightAt: HeightAt): Pick<Camera, 'at' | 'scale'> {
  if (!area) return { at: [1, 2, 0], scale: Math.min(width / 112, (height * 0.9) / (150 * Math.sin(STRAIGHT.tilt))) };
  const [x, y] = toModel(area);
  return { at: [x, y, heightAt(x, y)], scale: Math.min(width * 0.44, height * 0.55) / (area.radius / 10) };
}

/** What a web map shows in its middle, as close as the model can. */
export function seenFrom(viewpoint: Viewpoint, heightAt: HeightAt): Pick<Camera, 'at' | 'scale'> {
  const [x, y] = toModel(viewpoint.center);
  return { at: [x, y, heightAt(x, y)], scale: clamp(scaleOf(viewpoint), MIN_SCALE, MAX_SCALE) };
}

export function viewpointOf({ at, scale }: Pick<Camera, 'at' | 'scale'>): Viewpoint {
  const center = toPoint(at);
  return { center, zoom: zoomOf(scale, center) };
}

export interface Projection {
  /** Where `camera.at` is on the screen. */
  middle: Pixel;
  camera: Camera;
  toScreen: (position: Position) => Pixel;
  /** The ground seen at a pixel. */
  toGround: (pixel: Pixel, heightAt: HeightAt) => Position;
}

/** Above the highest summit. */
const SKY = 6;
const STEPS = 60;

export function project({ width, height }: Size, camera: Camera): Projection {
  const { turn, tilt, at, scale } = camera;
  const [cosTurn, sinTurn, cosTilt, sinTilt] = [Math.cos(turn), Math.sin(turn), Math.cos(tilt), Math.sin(tilt)];
  const middle = { x: width / 2, y: height / 2 };
  return {
    middle, camera,
    toScreen([px, py, pz]) {
      const [x, y] = [px - at[0], py - at[1]];
      return {
        x: middle.x + (x * cosTurn - y * sinTurn) * scale,
        y: middle.y - ((x * sinTurn + y * cosTurn) * sinTilt + (pz - at[2]) * cosTilt) * scale,
      };
    },
    toGround(pixel, heightAt) {
      const [right, up] = [(pixel.x - middle.x) / scale, (middle.y - pixel.y) / scale];
      /** All that is behind this pixel, by height. */
      const behind = (z: number): Position => {
        const far = (up - (z - at[2]) * cosTilt) / sinTilt;
        return [at[0] + right * cosTurn + far * sinTurn, at[1] - right * sinTurn + far * cosTurn, z];
      };
      const isUnder = ([x, y, z]: Position) => heightAt(x, y) >= z;
      // Down from the sky to the first slope met, then closer and closer to it.
      let step = 0;
      while (step < STEPS && !isUnder(behind(SKY * (1 - step / STEPS)))) step += 1;
      let [under, over] = [SKY * (1 - step / STEPS), SKY * (1 - Math.max(0, step - 1) / STEPS)];
      for (let round = 0; round < 20; round += 1) {
        const half = (under + over) / 2;
        if (isUnder(behind(half))) under = half;
        else over = half;
      }
      return behind(under);
    },
  };
}

/** What the fingers did: moved together, spread, and turned, in radians, clockwise. */
export interface Move {
  from: Pixel;
  to: Pixel;
  factor?: number;
  turn?: number;
}

/** The ground follows the fingers: what was under them stays under them. */
export function moved(size: Size, camera: Camera, { from, to, factor = 1, turn = 0 }: Move, heightAt: HeightAt): Camera {
  const { middle, toGround } = project(size, camera);
  const held = toGround(from, heightAt);
  const next = { ...camera, turn: camera.turn - turn, scale: clamp(camera.scale * factor, MIN_SCALE, MAX_SCALE) };
  const [x, y] = project(size, { ...next, at: held }).toGround({ x: 2 * middle.x - to.x, y: 2 * middle.y - to.y }, heightAt);
  const at = [clamp(x, WEST, EAST), clamp(y, SOUTH, NORTH)] as const;
  return { ...next, at: [...at, heightAt(...at)] };
}

export const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

/** Pushes apart what overlaps, as little as possible. */
export function spread(points: Pixel[], gap: number): Pixel[] {
  const placed = points.map((point) => ({ ...point }));
  for (let round = 0; round < 40; round += 1) {
    for (const [index, a] of placed.entries()) {
      for (const [offset, b] of placed.slice(index + 1).entries()) {
        let [x, y] = [b.x - a.x, b.y - a.y];
        let far = Math.hypot(x, y);
        if (far >= gap) continue;
        // At the same place: any direction, but always the same.
        if (far < 0.3) [x, y, far] = [Math.cos(index + offset), Math.sin(index + offset), 1];
        const push = (gap - far) / far / 2;
        a.x -= x * push;
        a.y -= y * push;
        b.x += x * push;
        b.y += y * push;
      }
    }
  }
  return placed;
}
