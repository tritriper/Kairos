import type { Model } from '../../shared/map.ts';
import type { Point } from '../explore/select.ts';
import type { Pixel } from '../map/groups.ts';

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
export function heightFinder(model: Model): (x: number, y: number) => number {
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

/** How the model is looked at. */
export interface Camera {
  /** In radians: around the vertical, then above the ground. */
  turn: number;
  tilt: number;
  zoom: number;
  /** Moved by the fingers, in pixels. */
  dx: number;
  dy: number;
}

export const HOME: Camera = { turn: 0, tilt: 0.85, zoom: 1, dx: 0, dy: 0 };

export interface Projection {
  /** Pixels for one unit. */
  scale: number;
  target: Position;
  /** Where the target is on the screen. */
  middle: Pixel;
  camera: Camera;
  toScreen: (position: Position) => Pixel;
}

/** Without a radius, `target` is ignored: the whole country fills the screen. */
export function project({ width, height }: { width: number; height: number }, camera: Camera, target: Position, radius: number | null): Projection {
  const { turn, tilt, zoom, dx, dy } = camera;
  const [cosTurn, sinTurn, cosTilt, sinTilt] = [Math.cos(turn), Math.sin(turn), Math.cos(tilt), Math.sin(tilt)];
  const scale = zoom * (radius ? Math.min(width * 0.44, height * 0.55) / (radius / 10) : Math.min(width / 112, (height * 0.9) / (150 * sinTilt)));
  const middle = { x: width / 2 + dx, y: height * (radius ? 0.52 : 0.5) + dy };
  const origin = radius ? target : ([1, 2, 0] as Position);
  return {
    scale, target: origin, middle, camera,
    toScreen([px, py, pz]) {
      const [x, y] = [px - origin[0], py - origin[1]];
      return {
        x: middle.x + (x * cosTurn - y * sinTurn) * scale,
        y: middle.y - ((x * sinTurn + y * cosTurn) * sinTilt + (pz - origin[2]) * cosTilt) * scale,
      };
    },
  };
}

/** Pushes apart what overlaps, as little as possible. */
export function spread(points: Pixel[], gap: number): Pixel[] {
  const moved = points.map((point) => ({ ...point }));
  for (let round = 0; round < 40; round += 1) {
    for (const [index, a] of moved.entries()) {
      for (const [offset, b] of moved.slice(index + 1).entries()) {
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
  return moved;
}
