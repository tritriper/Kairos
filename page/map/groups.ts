/** A position on the screen, in pixels. */
export interface Pixel {
  x: number;
  y: number;
}

export interface Group<T> extends Pixel {
  items: T[];
}

/**
 * Puts together what would overlap. The first item of a group gives its position: with the best items first, the best one
 * is always exactly where it should be.
 */
export function groupClose<T>(items: { item: T; at: Pixel }[], gap: number): Group<T>[] {
  const groups: Group<T>[] = [];
  // Only the neighbouring cells can hold a group that is close enough.
  const cells = new Map<string, Group<T>[]>();
  const cellOf = (value: number) => Math.floor(value / gap);
  for (const { item, at } of items) {
    const [column, row] = [cellOf(at.x), cellOf(at.y)];
    let best: Group<T> | null = null;
    let bestDistance = gap;
    for (let x = column - 1; x <= column + 1; x += 1) {
      for (let y = row - 1; y <= row + 1; y += 1) {
        for (const group of cells.get(`${x} ${y}`) ?? []) {
          const distance = Math.hypot(group.x - at.x, group.y - at.y);
          if (distance < bestDistance) [best, bestDistance] = [group, distance];
        }
      }
    }
    if (best) best.items.push(item);
    else {
      const group = { ...at, items: [item] };
      groups.push(group);
      const key = `${column} ${row}`;
      cells.set(key, [...(cells.get(key) ?? []), group]);
    }
  }
  return groups;
}

/** How a map is turned and tilted, in degrees. */
export interface Angles {
  bearing: number;
  pitch: number;
}

const RADIAN = Math.PI / 180;

/** Where pixels of a straight map go once it is turned and tilted, without the perspective: far away, some points may still touch. */
export function seen({ x, y }: Pixel, { bearing, pitch }: Angles): Pixel {
  const [cos, sin] = [Math.cos(bearing * RADIAN), Math.sin(bearing * RADIAN)];
  return { x: x * cos + y * sin, y: (y * cos - x * sin) * Math.cos(pitch * RADIAN) };
}

/** Back to the straight map. */
export function unseen({ x, y }: Pixel, { bearing, pitch }: Angles): Pixel {
  const [cos, sin] = [Math.cos(bearing * RADIAN), Math.sin(bearing * RADIAN)];
  const far = y / Math.cos(pitch * RADIAN);
  return { x: x * cos - far * sin, y: x * sin + far * cos };
}
