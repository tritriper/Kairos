import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readdir, rm, truncate, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, afterEach, before, mock, test } from 'node:test';
import { archive } from './fake-archive.ts';
import { Streets } from './streets.ts';

let root: string;
before(async () => {
  mock.method(console, 'error', () => undefined);
  root = await mkdtemp(path.join(tmpdir(), 'kairos-streets-'));
});
after(() => rm(root, { recursive: true }));
const { fetch } = globalThis;
afterEach(() => {
  globalThis.fetch = fetch;
});

const newFolder = () => mkdtemp(path.join(root, 'data-'));
const files = (folder: string) => readdir(path.join(folder, 'streets'));

/** A site that has the world of some days, and fails `failures` times first. */
function site(worlds: Record<string, Buffer>, failures = 0) {
  let left = failures;
  globalThis.fetch = async (input, init) => {
    const world = worlds[/(\d{8})\.pmtiles$/.exec(String(input))![1]!];
    if (!world) return new Response(null, { status: 404 });
    if (left-- > 0) throw new TypeError('fetch failed');
    if (init?.method === 'HEAD') return new Response(null);
    const [from, to] = /bytes=(\d+)-(\d+)/.exec(new Headers(init?.headers).get('Range')!)!.slice(1).map(Number) as [number, number];
    // The library asks for more than this small world has.
    const bytes = Buffer.alloc(to - from + 1);
    world.copy(bytes, 0, from, to + 1);
    return new Response(bytes, { status: 206 });
  };
}

const day = (back: number) => new Date(Date.now() - back * 86_400_000).toISOString().slice(0, 10).replaceAll('-', '');
const world = (text: string) => archive({ '0/0/0': text });

test('the newest world is cut, kept, and found again after a restart', async () => {
  const folder = await newFolder();
  assert.equal(new Streets(folder).state.file, null);
  site({ [day(2)]: world('today'), [day(3)]: world('older') });
  const streets = new Streets(folder, 0);
  assert.ok(streets.start());
  assert.equal(streets.state.progress, 0);
  assert.equal(streets.start(), false);
  await streets.done();
  const { file, progress, error } = streets.state;
  assert.deepEqual([progress, error], [null, null]);
  assert.ok(file!.version.startsWith(day(2)));
  assert.deepEqual(new Streets(folder).state.file, file);

  const all = await streets.read(file!.version, 0, 1_000_000);
  assert.equal(all!.length, file!.size);
  assert.equal(Buffer.from((await streets.read(file!.version, file!.size - 5, 100))!).toString(), 'today');
  assert.equal((await streets.read(file!.version, file!.size + 10, 100))!.length, 0);
  assert.equal(await streets.read('another', 0, 10), null);
});

test('a storage that gives fewer bytes than asked is an error, never a hole', async () => {
  const folder = await newFolder();
  site({ [day(0)]: world('today') });
  const streets = new Streets(folder, 0);
  streets.start();
  await streets.done();
  const { version, size } = streets.state.file!;
  await truncate(path.join(folder, 'streets', `streets-${version}.pmtiles`), size - 3);
  await assert.rejects(streets.read(version, 0, size), /instead of/);
});

test('newer streets replace the older ones', async () => {
  const folder = await newFolder();
  site({ [day(1)]: world('old') });
  const streets = new Streets(folder, 0);
  streets.start();
  await streets.done();
  const old = streets.state.file!.version;
  site({ [day(0)]: world('new one') });
  streets.start();
  await streets.done();
  assert.notEqual(streets.state.file!.version, old);
  assert.deepEqual(await files(folder), [`streets-${streets.state.file!.version}.pmtiles`]);
});

test('a short cut of the network is tried again', async () => {
  site({ [day(0)]: world('today') }, 2);
  const streets = new Streets(await newFolder(), 0);
  streets.start();
  await streets.done();
  assert.ok(streets.state.file);
});

test('a failure keeps the streets already there, says so, and leaves no rubbish', async () => {
  const folder = await newFolder();
  site({ [day(0)]: world('today') });
  const streets = new Streets(folder, 0);
  streets.start();
  await streets.done();
  const { file } = streets.state;
  site({ [day(0)]: world('today') }, 100);
  streets.start();
  await streets.done();
  assert.deepEqual(streets.state.file, file);
  assert.match(streets.state.error!, /échoué/);
  assert.equal((await files(folder)).length, 1);
});

test('what a restart cut short is cleaned, and what others put there is left alone', async () => {
  const folder = await newFolder();
  await mkdir(path.join(folder, 'streets', '@invented'), { recursive: true });
  for (const name of ['new', 'streets-20310101-1.pmtiles', 'streets-20310102-1.pmtiles']) {
    await writeFile(path.join(folder, 'streets', name), 'x');
  }
  assert.equal(new Streets(folder).state.file!.version, '20310102-1');
  assert.deepEqual((await files(folder)).toSorted(), ['@invented', 'streets-20310102-1.pmtiles']);
});
