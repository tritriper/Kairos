import { gzipSync } from 'node:zlib';
import { SharedPromiseCache, zxyToTileId, type Entry, type Header } from 'pmtiles';

/** Reads some bytes of the archive of the whole world. */
export type Read = (from: number, length: number) => Promise<Uint8Array<ArrayBuffer>>;
/** Writes some bytes of the new archive. */
export type Write = (bytes: Uint8Array, at: number) => Promise<unknown>;

export interface Box {
  west: number;
  south: number;
  east: number;
  north: number;
}

const HEADER_BYTES = 127;
/** Readers get the header and the first directory in one go of this size: both must fit in it. */
const FIRST_BYTES = 16_384;
const LEAF_ENTRIES = 4096;
/** Asking for a few useless bytes is quicker than one more request. */
const MAX_GAP = 64 * 1024;
/** Small, because the server has little memory. */
const MAX_REQUEST = 2 * 1024 ** 2;
const PARALLEL = 3;

/**
 * Copies the tiles of some boxes, down to a zoom, from a PMTiles archive into a new smaller one.
 * Format: https://github.com/protomaps/PMTiles/blob/main/spec/v3/spec.md
 */
export async function extract(
  read: Read, write: Write, boxes: Box[], maxZoom: number, onProgress: (part: number) => void,
): Promise<{ size: number }> {
  const source = { getKey: () => 'world', getBytes: async (from: number, length: number) => ({ data: (await read(from, length)).buffer }) };
  // Directories are read once each: keeping them would only take memory.
  const cache = new SharedPromiseCache(2);
  const header = await cache.getHeader(source);
  const zoom = Math.min(maxZoom, header.maxZoom);
  const wanted = tilesIn(boxes, header.minZoom, zoom);

  /** A run is several tiles in a row with the same content: the sea. */
  const found: Entry[] = [];
  let addressed = 0;
  const keep = (tileId: number, { offset, length }: Entry) => {
    addressed++;
    const last = found.at(-1);
    if (last && last.offset === offset && last.tileId + last.runLength === tileId) last.runLength++;
    else found.push({ tileId, offset, length, runLength: 1 });
  };
  const lookInto = async (offset: number, length: number): Promise<void> => {
    const entries = await cache.getDirectory(source, offset, length, header);
    for (const [index, entry] of entries.entries()) {
      const end = entry.runLength > 0 ? entry.tileId + entry.runLength : (entries[index + 1]?.tileId ?? Infinity);
      let at = firstFrom(wanted, entry.tileId);
      if (at === wanted.length || wanted[at]! >= end) continue;
      if (entry.runLength === 0) await lookInto(header.leafDirectoryOffset + entry.offset, entry.length);
      else for (; at < wanted.length && wanted[at]! < end; at++) keep(wanted[at]!, entry);
    }
  };
  await lookInto(header.rootDirectoryOffset, header.rootDirectoryLength);
  if (found.length === 0) throw new Error('no tile in the boxes');

  // The sea is one image used everywhere: each content is copied once.
  const lengths = new Map(found.map(({ offset, length }) => [offset, length]));
  const moved = new Map<number, number>();
  let tileBytes = 0;
  const contents = [...lengths].toSorted(([a], [b]) => a - b);
  for (const [offset, length] of contents) {
    moved.set(offset, tileBytes);
    tileBytes += length;
  }

  const entries = found.map((entry) => ({ ...entry, offset: moved.get(entry.offset)! }));
  const { root, leaves } = directories(entries);
  const metadata = await read(header.jsonMetadataOffset, header.jsonMetadataLength);
  const start = HEADER_BYTES + root.length + metadata.length + leaves.length;
  await write(
    Buffer.concat([
      newHeader(header, boxes, zoom, {
        root: root.length, metadata: metadata.length, leaves: leaves.length, tiles: tileBytes,
        addressed, entries: entries.length, contents: contents.length,
      }),
      root, metadata, leaves,
    ]),
    0,
  );

  let copied = 0;
  const runs = group(contents);
  const copy = async (): Promise<void> => {
    for (let run = runs.shift(); run; run = runs.shift()) {
      const from = run[0]![0];
      const [last, length] = run.at(-1)!;
      const bytes = await read(header.tileDataOffset + from, last + length - from);
      // Without the gaps, what follows in the world follows in the copy.
      const kept = Buffer.concat(run.map(([offset, size]) => bytes.subarray(offset - from, offset - from + size)));
      await write(kept, start + moved.get(from)!);
      copied += kept.length;
      onProgress(copied / tileBytes);
    }
  };
  await Promise.all(Array.from({ length: PARALLEL }, copy));
  return { size: start + tileBytes };
}

/** Identifiers of all the tiles that touch the boxes, in order. */
function tilesIn(boxes: Box[], minZoom: number, maxZoom: number): Float64Array {
  const ids = new Set<number>();
  for (let z = minZoom; z <= maxZoom; z++) {
    const last = 2 ** z - 1;
    const clamp = (value: number) => Math.max(0, Math.min(last, Math.floor(value * 2 ** z)));
    for (const { west, south, east, north } of boxes) {
      for (let x = clamp((west + 180) / 360); x <= clamp((east + 180) / 360); x++) {
        for (let y = clamp(row(north)); y <= clamp(row(south)); y++) ids.add(zxyToTileId(z, x, y));
      }
    }
  }
  return Float64Array.from(ids).toSorted();
}

/** From 0 in the north to 1 in the south, in the usual web map grid. */
const row = (latitude: number) => (1 - Math.asinh(Math.tan((latitude * Math.PI) / 180)) / Math.PI) / 2;

/** Index of the first value that is `least` or more. */
function firstFrom(sorted: Float64Array, least: number): number {
  let [low, high] = [0, sorted.length];
  while (low < high) {
    const middle = (low + high) >> 1;
    if (sorted[middle]! < least) low = middle + 1;
    else high = middle;
  }
  return low;
}

type Content = [offset: number, length: number];

function group(contents: Content[]): Content[][] {
  const runs: Content[][] = [];
  for (const content of contents) {
    const run = runs.at(-1);
    const [offset, length] = content;
    const [last, lastLength] = run?.at(-1) ?? [0, 0];
    if (run && offset - (last + lastLength) <= MAX_GAP && offset + length - run[0]![0] <= MAX_REQUEST) run.push(content);
    else runs.push([content]);
  }
  return runs;
}

/** One directory, or a first one that points to others when there are too many entries. */
function directories(entries: Entry[]): { root: Buffer; leaves: Buffer } {
  const alone = directory(entries);
  if (HEADER_BYTES + alone.length <= FIRST_BYTES) return { root: alone, leaves: Buffer.alloc(0) };
  for (let size = LEAF_ENTRIES; ; size *= 2) {
    const pointers: Entry[] = [];
    const leaves: Buffer[] = [];
    let offset = 0;
    for (let from = 0; from < entries.length; from += size) {
      const leaf = directory(entries.slice(from, from + size));
      pointers.push({ tileId: entries[from]!.tileId, offset, length: leaf.length, runLength: 0 });
      leaves.push(leaf);
      offset += leaf.length;
    }
    const root = directory(pointers);
    if (HEADER_BYTES + root.length <= FIRST_BYTES) return { root, leaves: Buffer.concat(leaves) };
  }
}

function directory(entries: Entry[]): Buffer {
  const bytes: number[] = [];
  const put = (value: number) => {
    let rest = value;
    for (; rest > 0x7f; rest = Math.floor(rest / 128)) bytes.push((rest % 128) | 0x80);
    bytes.push(rest);
  };
  put(entries.length);
  entries.forEach(({ tileId }, index) => put(tileId - (entries[index - 1]?.tileId ?? 0)));
  for (const { runLength } of entries) put(runLength);
  for (const { length } of entries) put(length);
  entries.forEach(({ offset }, index) => {
    const before = entries[index - 1];
    put(before && before.offset + before.length === offset ? 0 : offset + 1);
  });
  return gzipSync(Uint8Array.from(bytes));
}

interface Sizes {
  root: number;
  metadata: number;
  leaves: number;
  tiles: number;
  addressed: number;
  entries: number;
  contents: number;
}

function newHeader(world: Header, boxes: Box[], maxZoom: number, sizes: Sizes): Buffer {
  const header = Buffer.alloc(HEADER_BYTES);
  header.write('PMTiles', 0, 'latin1');
  header.writeUInt8(3, 7);
  let offset = HEADER_BYTES;
  for (const [index, length] of [sizes.root, sizes.metadata, sizes.leaves, sizes.tiles].entries()) {
    header.writeBigUInt64LE(BigInt(offset), 8 + index * 16);
    header.writeBigUInt64LE(BigInt(length), 16 + index * 16);
    offset += length;
  }
  for (const [index, count] of [sizes.addressed, sizes.entries, sizes.contents].entries()) {
    header.writeBigUInt64LE(BigInt(count), 72 + index * 8);
  }
  // Tiles are in the order of their identifiers.
  header.writeUInt8(world.clustered ? 1 : 0, 96);
  header.writeUInt8(world.internalCompression, 97);
  header.writeUInt8(world.tileCompression, 98);
  header.writeUInt8(world.tileType, 99);
  header.writeUInt8(world.minZoom, 100);
  header.writeUInt8(maxZoom, 101);
  const [{ west, south, east, north }] = boxes as [Box];
  for (const [index, degrees] of [west, south, east, north].entries()) header.writeInt32LE(Math.round(degrees * 1e7), 102 + index * 4);
  header.writeUInt8(maxZoom, 118);
  for (const [index, degrees] of [(west + east) / 2, (south + north) / 2].entries()) {
    header.writeInt32LE(Math.round(degrees * 1e7), 119 + index * 4);
  }
  return header;
}
