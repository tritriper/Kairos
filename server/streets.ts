import { mkdirSync, readdirSync, rmSync, statSync } from 'node:fs';
import { open, rename, rm } from 'node:fs/promises';
import path from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import type { StreetsFile, StreetsState } from '../shared/streets.ts';
import { extract, type Box, type Read } from './archive.ts';

/** OpenStreetMap for the whole world, made again each day and kept for a week. Cutting a piece out is what it is meant for. */
const WORLD = 'https://build.protomaps.com';
const DAYS = 7;
/** The country, then the Chatham Islands, on the other side of 180°. */
const BOXES: Box[] = [
  { west: 166.2, south: -47.5, east: 178.7, north: -34.2 },
  { west: -177.3, south: -44.7, east: -175.8, north: -43.5 },
];
/** All the streets and their names. One more level would double the size. */
const MAX_ZOOM = 14;

const NAME = /^streets-(.+)\.pmtiles$/;
const UNFINISHED = 'new';
const TRIES = 4;
const REQUEST_MS = 5 * 60_000;

/** The file of the streets, beside the database: 300 MB that can always be fetched again have no place in its backups. */
export class Streets {
  readonly #dir: string;
  readonly #retryMs: number;
  readonly #stopper = new AbortController();
  #file: StreetsFile | null = null;
  #progress: number | null = null;
  #error: string | null = null;
  #running: Promise<void> | null = null;
  readonly #pathOf = (version: string) => path.join(this.#dir, `streets-${version}.pmtiles`);

  constructor(dataDir: string, retryMs = 2000) {
    this.#dir = path.join(dataDir, 'streets');
    this.#retryMs = retryMs;
    mkdirSync(this.#dir, { recursive: true });
    // Left by a fetch that a restart cut short.
    rmSync(path.join(this.#dir, UNFINISHED), { force: true });
    const versions = readdirSync(this.#dir).toSorted().flatMap((name) => NAME.exec(name)?.[1] ?? []);
    const newest = versions.pop();
    for (const version of versions) rmSync(this.#pathOf(version), { force: true });
    if (newest) this.#file = { version: newest, size: statSync(this.#pathOf(newest)).size };
  }

  get state(): StreetsState {
    return { file: this.#file, progress: this.#progress, error: this.#error };
  }

  /** Fetches the newest streets, in the background. False when it is already doing so. */
  start(): boolean {
    if (this.#running) return false;
    this.#progress = 0;
    this.#error = null;
    this.#running = this.#fetch()
      .catch((error: unknown) => {
        if (this.#stopper.signal.aborted) return;
        console.error('streets:', error);
        this.#error = 'La récupération des rues a échoué. Réessaie plus tard.';
      })
      .finally(() => {
        this.#progress = null;
        this.#running = null;
      });
    return true;
  }

  /** Resolves when nothing runs any more. */
  async stop(): Promise<void> {
    this.#stopper.abort();
    await this.#running;
  }

  /** For the tests: waits for the end of what was started. */
  async done(): Promise<void> {
    await this.#running;
  }

  /** Some bytes of the file, fewer at its end. Null when this version is gone. */
  async read(version: string, from: number, length: number): Promise<Uint8Array<ArrayBuffer> | null> {
    if (version !== this.#file?.version) return null;
    const { size } = this.#file;
    const file = await open(this.#pathOf(version)).catch(() => null);
    // Replaced just now.
    if (!file) return null;
    try {
      const bytes = new Uint8Array(Math.max(0, Math.min(length, size - from)));
      const { bytesRead } = await file.read(bytes, 0, bytes.length, from);
      // The phone keeps what it gets: never fill a hole with zeros.
      if (bytesRead !== bytes.length) throw new Error(`streets: ${bytesRead} bytes read instead of ${bytes.length}`);
      return bytes;
    } finally {
      await file.close();
    }
  }

  async #fetch(): Promise<void> {
    const day = await this.#newestDay();
    const temporary = path.join(this.#dir, UNFINISHED);
    const file = await open(temporary, 'w');
    let size: number;
    try {
      const read: Read = (from, length) => this.#ask(`${WORLD}/${day}.pmtiles`, from, length);
      ({ size } = await extract(read, async (bytes, at) => {
        const { bytesWritten } = await file.write(bytes, 0, bytes.length, at);
        if (bytesWritten !== bytes.length) throw new Error('no room left');
      }, BOXES, MAX_ZOOM, (progress) => {
        this.#progress = progress;
      }));
      await file.sync();
      await file.close();
    } catch (error) {
      // A full network volume may fail here too: the file must go all the same.
      await file.close().catch(() => undefined);
      await rm(temporary, { force: true });
      throw error;
    }
    const version = `${day}-${size}`;
    const old = this.#file?.version;
    await rename(temporary, this.#pathOf(version));
    this.#file = { version, size };
    if (old && old !== version) await rm(this.#pathOf(old), { force: true });
  }

  async #newestDay(): Promise<string> {
    for (let back = 0; back <= DAYS; back++) {
      const day = new Date(Date.now() - back * 86_400_000).toISOString().slice(0, 10).replaceAll('-', '');
      const isThere = await this.#insist(async () => (await fetch(`${WORLD}/${day}.pmtiles`, { method: 'HEAD', signal: this.#limit() })).ok);
      if (isThere) return day;
    }
    throw new Error('no recent map of the world');
  }

  #limit = () => AbortSignal.any([this.#stopper.signal, AbortSignal.timeout(REQUEST_MS)]);

  #ask(url: string, from: number, length: number): Promise<Uint8Array<ArrayBuffer>> {
    return this.#insist(async () => {
      const response = await fetch(url, { headers: { Range: `bytes=${from}-${from + length - 1}` }, signal: this.#limit() });
      // 200 would be the whole world.
      if (response.status !== 206) {
        await response.body?.cancel();
        throw new Error(`status ${response.status}`);
      }
      const bytes = new Uint8Array(await response.arrayBuffer());
      if (bytes.length !== length) throw new Error(`${bytes.length} bytes instead of ${length}`);
      return bytes;
    });
  }

  /** The network of a house has holes: tries again a few times. */
  async #insist<T>(ask: () => Promise<T>): Promise<T> {
    for (let tries = 1; ; tries++) {
      try {
        return await ask();
      } catch (error) {
        if (tries === TRIES || this.#stopper.signal.aborted) throw error;
        await wait(tries * this.#retryMs, undefined, { signal: this.#stopper.signal });
      }
    }
  }
}
