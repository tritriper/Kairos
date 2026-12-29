/** Decodes a line of `shared/map.ts` into points [latitude, longitude]. The altitude is left out: nothing draws it yet. */
export function decodeLine(text: string): [number, number][] {
  const points: [number, number][] = [];
  const sum = [0, 0, 0];
  let index = 0;
  while (index < text.length) {
    for (let axis = 0; axis < 3; axis += 1) {
      let [value, shift, chunk] = [0, 0, 0];
      do {
        chunk = text.charCodeAt(index++) - 63;
        value |= (chunk & 31) << shift;
        shift += 5;
      } while (chunk >= 32);
      sum[axis]! += value & 1 ? ~(value >> 1) : value >> 1;
    }
    points.push([sum[0]! / 1e5, sum[1]! / 1e5]);
  }
  return points;
}
