import type { RangeResponse, Source } from 'pmtiles';
import { PART_BYTES, type StreetsFile } from '../../shared/streets.ts';
import { ApiError, streetBytes } from '../api.ts';
import { createStore } from '../store.ts';

/** Apart from the rest of the data: twenty times bigger, and kept only when asked. */
const CACHE = 'streets';
/** Written last: the streets are then all there. */
const DONE = '/streets/done';
const partPath = (version: string, index: number) => `/streets/${version}/${index}`;
/** Without a limit, a dead connection would hold everything. */
const PART_TIMEOUT_MS = 120_000;
const READ_TIMEOUT_MS = 30_000;
/** How long to wait before asking again a server that did not answer. */
const RETRY_MS = 15_000;

export interface Streets {
  /** The streets this phone has, whole. */
  saved: StreetsFile | null;
  /** Something is there, whole or not: it takes room. */
  hasParts: boolean;
  /** From 0 to 1 while they arrive, null otherwise. */
  progress: number | null;
  /** Why they stopped arriving. What came is not lost. */
  error: string | null;
  /** False while the server does not answer: only what is on the phone can be drawn. */
  isReachable: boolean;
}

const NOTHING = { saved: null, hasParts: false, progress: null, error: null } as const;
export const streetsStore = createStore<Streets>({ ...NOTHING, isReachable: true });
const change = (part: Partial<Streets>) => streetsStore.set({ ...streetsStore.get(), ...part });

let keeping: { stopper: AbortController; end: Promise<void> } | null = null;

/** Looks at what this phone has. */
export async function openStreets(): Promise<void> {
  try {
    const cache = await caches.open(CACHE);
    const done = await cache.match(DONE);
    change({ saved: done ? await done.json() : null, hasParts: (await cache.keys()).length > 0 });
  } catch {
    // A browser without a cache kept nothing.
  }
}

/** Brings the whole file on the phone, part by part: after a cut, it goes on from there. */
export function keepStreets(file: StreetsFile): Promise<void> {
  if (keeping) return keeping.end;
  const stopper = new AbortController();
  change({ progress: 0, error: null });
  // A screen that sleeps stops everything.
  const awake = navigator.wakeLock?.request('screen').catch(() => null);
  const end = bring(file, stopper.signal)
    .catch((error: unknown) => {
      if (stopper.signal.aborted) return;
      change({ error: error instanceof ApiError ? error.message : 'Il manque peut-être de la place sur ce téléphone.' });
    })
    .finally(() => {
      keeping = null;
      change({ progress: null });
      void awake?.then((lock) => lock?.release());
    });
  keeping = { stopper, end };
  return end;
}

async function bring({ version, size }: StreetsFile, signal: AbortSignal): Promise<void> {
  const cache = await caches.open(CACHE);
  // Of a try that newer streets made useless.
  await clean(cache, [version, streetsStore.get().saved?.version]);
  const count = Math.ceil(size / PART_BYTES);
  for (let index = 0; index < count; index++) {
    signal.throwIfAborted();
    const path = partPath(version, index);
    if (!(await cache.match(path))) {
      const from = index * PART_BYTES;
      const bytes = await streetBytes(version, from, PART_BYTES, {
        signal: AbortSignal.any([signal, AbortSignal.timeout(PART_TIMEOUT_MS)]), cache: 'no-store',
      });
      if (bytes.byteLength !== Math.min(PART_BYTES, size - from)) throw new ApiError(200, 'Réponse coupée. Réessaie.');
      await cache.put(path, new Response(bytes));
    }
    change({ progress: (index + 1) / count, hasParts: true });
  }
  signal.throwIfAborted();
  await cache.put(DONE, Response.json({ version, size }));
  change({ saved: { version, size } });
  await clean(cache, [version]);
}

/** Deletes the parts of all the other versions. */
async function clean(cache: Cache, versions: (string | undefined)[]): Promise<void> {
  for (const { url } of await cache.keys()) {
    const { pathname } = new URL(url);
    if (pathname !== DONE && !versions.some((version) => pathname.startsWith(`/streets/${version}/`))) await cache.delete(pathname);
  }
}

/** What came stays, for the next try. */
export async function stopStreets(): Promise<void> {
  keeping?.stopper.abort();
  await keeping?.end;
}

/** Takes the streets off this phone, to leave or to get the room back. */
export async function forgetStreets(): Promise<void> {
  await stopStreets();
  change(NOTHING);
  await caches.delete(CACHE).catch(() => undefined);
}

/** Reads the streets from the phone when it has them, from the server otherwise. */
export class StreetsSource implements Source {
  readonly #file: StreetsFile;
  readonly #isSaved: boolean;
  readonly #parts = new Map<number, Promise<Blob | null>>();

  constructor(file: StreetsFile, isSaved: boolean) {
    this.#file = file;
    this.#isSaved = isSaved;
  }

  getKey = () => this.#file.version;

  async getBytes(offset: number, length: number, signal?: AbortSignal): Promise<RangeResponse> {
    const data = (this.#isSaved && (await this.#fromPhone(offset, length))) || (await this.#fromServer(offset, length, signal));
    return { data };
  }

  /** Null when a part is gone: the browser may have cleaned it. */
  async #fromPhone(offset: number, length: number): Promise<ArrayBuffer | null> {
    const end = Math.min(offset + length, this.#file.size);
    const pieces: Blob[] = [];
    for (let index = Math.floor(offset / PART_BYTES); index * PART_BYTES < end; index++) {
      const part = await this.#part(index);
      if (!part) return null;
      const start = index * PART_BYTES;
      pieces.push(part.slice(Math.max(0, offset - start), end - start));
    }
    return new Blob(pieces).arrayBuffer();
  }

  #part(index: number): Promise<Blob | null> {
    const known = this.#parts.get(index);
    if (known) return known;
    const part = caches.open(CACHE)
      .then((cache) => cache.match(partPath(this.#file.version, index)))
      .then((response) => response?.blob() ?? null, () => null);
    this.#parts.set(index, part);
    return part;
  }

  async #fromServer(offset: number, length: number, signal?: AbortSignal): Promise<ArrayBuffer> {
    try {
      // Says nothing of the server when it works: the browser may have it from an earlier time.
      return await streetBytes(this.#file.version, offset, length, {
        signal: AbortSignal.any([...(signal ? [signal] : []), AbortSignal.timeout(READ_TIMEOUT_MS)]),
      });
    } catch (error) {
      if (error instanceof ApiError && !signal?.aborted && streetsStore.get().isReachable) {
        change({ isReachable: false });
        this.#waitForServer();
      }
      throw error;
    }
  }

  /** Until the server answers again, even to say that it has newer streets: the map then asks which. */
  #waitForServer(): void {
    setTimeout(async () => {
      if (streetsStore.get().isReachable) return;
      const init: RequestInit = { signal: AbortSignal.timeout(READ_TIMEOUT_MS), cache: 'no-store' };
      const isBack = await streetBytes(this.#file.version, 0, 1, init).then(
        () => true,
        (error: unknown) => error instanceof ApiError && error.status === 404,
      );
      if (isBack) change({ isReachable: true });
      else this.#waitForServer();
    }, RETRY_MS);
  }
}
