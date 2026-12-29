import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PMTiles } from 'pmtiles';
import { extract, type Box, type Read } from './archive.ts';
import { archive, type Tiles } from './fake-archive.ts';

/** A box inside the tile 2/3/2, in the south-east of the world. */
const BOX: Box = { west: 170, south: -45, east: 172, north: -43 };

const reader = (bytes: Uint8Array): Read => async (from, length) => new Uint8Array(bytes.slice(from, from + length));

async function cut(world: Uint8Array, boxes: Box[], maxZoom: number) {
  const target = Buffer.alloc(world.length + 1024);
  let end = 0;
  const { size } = await extract(reader(world), async (bytes, at) => {
    target.set(bytes, at);
    end = Math.max(end, at + bytes.length);
  }, boxes, maxZoom, () => undefined);
  assert.equal(size, end);
  const read = reader(target.subarray(0, end));
  const tiles = new PMTiles({ getKey: () => 'cut', getBytes: async (from, length) => ({ data: (await read(from, length)).buffer }) });
  const at = async (z: number, x: number, y: number) => {
    const tile = await tiles.getZxy(z, x, y);
    return tile && Buffer.from(tile.data).toString();
  };
  return { tiles, at };
}

/** Each tile says where it is. */
const WORLD: Tiles = {};
for (let z = 0; z <= 3; z++) {
  for (let x = 0; x < 2 ** z; x++) for (let y = 0; y < 2 ** z; y++) WORLD[`${z}/${x}/${y}`] = `${z} ${x} ${y}`;
}

test('only the tiles of the box are copied, down to the zoom asked', async () => {
  const { tiles, at } = await cut(archive(WORLD), [BOX], 2);
  assert.equal(await at(0, 0, 0), '0 0 0');
  assert.equal(await at(2, 3, 2), '2 3 2');
  assert.equal(await at(2, 0, 0), undefined);
  assert.equal(await at(3, 7, 5), undefined);
  const { maxZoom, numAddressedTiles } = await tiles.getHeader();
  assert.deepEqual([maxZoom, numAddressedTiles], [2, 3]);
});

test('directories that point to others are followed', async () => {
  const { at } = await cut(archive(WORLD, { leafSize: 10 }), [BOX], 3);
  assert.equal(await at(3, 7, 5), '3 7 5');
});

test('two boxes on both sides of 180° give both sides', async () => {
  const { at } = await cut(archive(WORLD), [BOX, { west: -177, south: -44.5, east: -176, north: -43.5 }], 3);
  assert.equal(await at(3, 7, 5), '3 7 5');
  assert.equal(await at(3, 0, 5), '3 0 5');
  assert.equal(await at(3, 1, 5), undefined);
});

test('the same sea in many places is copied once', async () => {
  const sea = Object.fromEntries(Object.keys(WORLD).map((address) => [address, 'sea']));
  const { tiles, at } = await cut(archive(sea), [{ west: -179, south: -80, east: 179, north: 80 }], 3);
  assert.equal(await at(3, 7, 5), 'sea');
  assert.equal(await at(1, 0, 1), 'sea');
  assert.equal((await tiles.getHeader()).numTileContents, 1);
});

test('thousands of tiles still open with one small first directory', async () => {
  // Lengths that look random, so that directories cannot be squeezed to nothing.
  const many: Tiles = {};
  let seed = 1;
  for (let x = 0; x < 128; x++) for (let y = 0; y < 128; y++) {
    seed = (seed * 48_271) % 2_147_483_647;
    many[`7/${x}/${y}`] = `${x} ${y} ${'.'.repeat(seed % 300)}`;
  }
  const { tiles, at } = await cut(archive(many, { leafSize: 1000 }), [{ west: -179.9, south: -85, east: 179.9, north: 85 }], 7);
  assert.ok((await tiles.getHeader()).leafDirectoryLength! > 0);
  assert.equal(await at(7, 100, 90), many['7/100/90']);
  assert.equal(await at(7, 3, 4), many['7/3/4']);
});

test('nothing in the boxes is an error, not an empty map', async () => {
  await assert.rejects(cut(archive({ '3/0/0': 'far' }), [BOX], 3));
});
