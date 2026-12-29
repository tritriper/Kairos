import type { Pixel } from './groups.ts';

export interface Box extends Pixel {
  width: number;
  height: number;
}

export interface Label<T> {
  item: T;
  width: number;
  height: number;
  /** Top left corners to try, the preferred one first. */
  corners: Pixel[];
}

/** Places each label where it covers nothing. The first ones choose first; the ones without room are left out. */
export function placeLabels<T>(labels: Label<T>[], obstacles: Box[]): { item: T; at: Pixel }[] {
  const taken = [...obstacles];
  const placed: { item: T; at: Pixel }[] = [];
  for (const { item, width, height, corners } of labels) {
    const at = corners.find((corner) => !taken.some((box) => overlap(box, { ...corner, width, height })));
    if (!at) continue;
    taken.push({ ...at, width, height });
    placed.push({ item, at });
  }
  return placed;
}

const overlap = (a: Box, b: Box) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
