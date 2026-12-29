import { gzipSync } from 'node:zlib';
import { zxyToTileId } from 'pmtiles';

/** Contents by address « zoom/x/y ». */
export type Tiles = Record<string, string>;

/** A small PMTiles archive in memory, for the tests. `leafSize`: spread the entries over directories of that many. */
export function archive(tiles: Tiles, { leafSize = Infinity } = {}): Buffer {
  const all = Object.entries(tiles)
    .map(([address, text]) => ({ id: zxyToTileId(...(address.split('/').map(Number) as [number, number, number])), text }))
    .toSorted((a, b) => a.id - b.id);
  const places = new Map<string, number>();
  const texts: Buffer[] = [];
  let length = 0;
  for (const { text } of all) {
    if (places.has(text)) continue;
    places.set(text, length);
    length += texts[texts.push(Buffer.from(text)) - 1]!.length;
  }
  const rows = all.map(({ id, text }) => [id, 1, Buffer.byteLength(text), places.get(text)! + 1]);
  let root = directory(rows);
  const leaves: Buffer[] = [];
  if (rows.length > leafSize) {
    const pointers: number[][] = [];
    let offset = 0;
    for (let from = 0; from < rows.length; from += leafSize) {
      const leaf = directory(rows.slice(from, from + leafSize));
      pointers.push([rows[from]![0]!, 0, leaf.length, offset + 1]);
      leaves.push(leaf);
      offset += leaf.length;
    }
    root = directory(pointers);
  }
  const parts = [root, gzipSync('{}'), Buffer.concat(leaves), Buffer.concat(texts)];
  const header = Buffer.alloc(127);
  header.write('PMTiles\x03', 0, 'latin1');
  let at = header.length;
  for (const [index, part] of parts.entries()) {
    header.writeBigUInt64LE(BigInt(at), 8 + index * 16);
    header.writeBigUInt64LE(BigInt(part.length), 16 + index * 16);
    at += part.length;
  }
  // Clustered, directories in gzip, tiles as they are, of the vector kind.
  header.set([1, 2, 1, 1, 0, Math.max(...Object.keys(tiles).map((address) => Number(address.split('/')[0])))], 96);
  return Buffer.concat([header, ...parts]);
}

/** Rows: identifier, run length, length, offset + 1. Written column by column. */
function directory(rows: number[][]): Buffer {
  const values = [rows.length, ...rows.map(([id], index) => id! - (rows[index - 1]?.[0] ?? 0))];
  for (const column of [1, 2, 3]) values.push(...rows.map((row) => row[column]!));
  return gzipSync(Buffer.from(values.flatMap(varint)));
}

function varint(value: number): number[] {
  return value < 128 ? [value] : [(value % 128) | 128, ...varint(Math.floor(value / 128))];
}
