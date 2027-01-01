import type { Pixel } from './groups.ts';

/** A map less tilted than this, in degrees, is read as flat: seen from above, what rises would hide its own place. */
export const TILTED = 25;
/** How much the button tilts it. */
export const TILT = 55;
/** Where the foot of the time stands on a tilted screen, from its top: what rises from there fills the screen. */
export const FOOT = 0.72;
/** Where the time ends, in pixels from the top of the screen. */
const TOP = 56;

export interface Size {
  width: number;
  height: number;
}

/** On the web maps: 0 to 1 from west to east and from north to south, and as much upwards. */
export type Spatial = [x: number, y: number, z: number];

export interface Seen extends Pixel {
  /** 1 in the middle of the screen, less when it is further: how big things look. */
  scale: number;
}

/** What turns a place and a height into pixels, from the matrix of the map. Null behind the camera. */
export type Look = (at: Spatial) => Seen | null;

export function lookFrom(matrix: ArrayLike<number>, { width, height }: Size): Look {
  const row = (index: number, [x, y, z]: Spatial) => matrix[index]! * x + matrix[index + 4]! * y + matrix[index + 8]! * z + matrix[index + 12]!;
  // The middle of the screen is where both are 0: its distance follows from the two rows that say so, and the ground.
  const middle = distanceOfMiddle(matrix);
  return (at) => {
    const distance = row(3, at);
    if (distance < middle * 0.12) return null;
    return {
      x: ((row(0, at) / distance + 1) * width) / 2,
      y: ((1 - row(1, at) / distance) * height) / 2,
      scale: Math.max(0.45, Math.min(1.4, middle / distance)),
    };
  };
}

/** Solves for the point of the ground in the middle of the screen, then gives its distance. */
function distanceOfMiddle(m: ArrayLike<number>): number {
  const [a, b, e] = [m[0]!, m[4]!, -m[12]!];
  const [c, d, f] = [m[1]!, m[5]!, -m[13]!];
  const area = a * d - b * c;
  const [x, y] = [(e * d - b * f) / area, (a * f - e * c) / area];
  return m[3]! * x + m[7]! * y + m[15]!;
}

/** From 0 on a map read as flat to 1: the time rises while the map is being tilted. */
export function riseAt(pitch: number): number {
  const part = Math.max(0, Math.min(1, (pitch - 20) / 20));
  return part * part * (3 - 2 * part);
}

/** How high the time goes above a foot, for its end to be at the top of the screen. `most`: where to stop looking. */
export function columnOver([x, y]: readonly [number, number], look: Look, most: number): number {
  let [low, high] = [0, most];
  for (let round = 0; round < 16; round += 1) {
    const half = (low + high) / 2;
    const top = look([x, y, half]);
    if (top && top.y > TOP) low = half;
    else high = half;
  }
  return low;
}
