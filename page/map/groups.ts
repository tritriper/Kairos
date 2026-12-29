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
