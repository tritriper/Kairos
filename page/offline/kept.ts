import { ApiError, isRefused, readIfNewer } from '../api.ts';
import { createStore } from '../store.ts';

/** Not one of the caches that the worker cleans. */
const CACHE = 'data';
/** Long enough for a few megabytes on a bad network. Without a limit, a dead connection would block the next checks. */
const TIMEOUT_MS = 120_000;

export interface Copy<T> {
  /** Null before the first download, and once the code is refused. */
  items: T[] | null;
  /** When the server last confirmed that nothing newer exists. */
  checkedAt: string | null;
  /** False when the phone could not write it: it would be lost at the next opening. */
  isSaved: boolean;
  isChecking: boolean;
  /** Why the last check failed. */
  failure: ApiError | null;
}

const NOTHING = { items: null, checkedAt: null, isSaved: false } as const;

/** A list of the server kept on the phone: always read from there, replaced when the server has a newer one. */
export class Kept<T> {
  readonly #path: string;
  readonly #timeoutMs: number;
  readonly #canEmpty: boolean;
  readonly #store = createStore<Copy<T>>({ ...NOTHING, isChecking: false, failure: null });
  #etag: string | null = null;
  #reading: Promise<void> | null = null;
  #checking: Promise<void> | null = null;
  #stopper = new AbortController();

  /** `canEmpty`: an empty list is a true answer, not a server that lost its data. */
  constructor(path: string, { timeoutMs = TIMEOUT_MS, canEmpty = false } = {}) {
    this.#path = path;
    this.#timeoutMs = timeoutMs;
    this.#canEmpty = canEmpty;
  }

  get = () => this.#store.get();
  use = () => this.#store.use();
  subscribe = (listener: () => void) => this.#store.subscribe(listener);

  /** Resolves as soon as there is something to show. Throws when there is nothing on the phone nor from the server. */
  async load(): Promise<void> {
    await (this.#reading ??= this.#read());
    const checking = this.check();
    if (this.get().items) return;
    await checking;
    const { items, failure } = this.get();
    // Stopped before the end, by a change of network or by leaving: there is no reason to show.
    if (!items) throw failure ?? new ApiError(0, 'Chargement interrompu. Réessaie.');
  }

  /** Asks the server for something newer. Never throws: the outcome is in the copy. */
  check(): Promise<void> {
    return (this.#checking ??= this.#ask().finally(() => {
      this.#checking = null;
    }));
  }

  /** The same, on a new network: what was running on the previous one may never end. */
  async checkAgain(): Promise<void> {
    await this.#stop();
    await this.check();
  }

  /** Erases the copy: nothing stays readable without a code. */
  async forget(): Promise<void> {
    // A check that ends later would save it again.
    await this.#stop();
    await this.#erase();
  }

  async #stop(): Promise<void> {
    this.#stopper.abort();
    await this.#checking;
  }

  async #ask(): Promise<void> {
    this.#stopper = new AbortController();
    const { signal } = this.#stopper;
    this.#change({ isChecking: true });
    try {
      // What could not be saved is asked again in full, for another try.
      const etag = this.get().isSaved ? this.#etag : null;
      const newer = await readIfNewer(this.#path, etag, AbortSignal.any([signal, AbortSignal.timeout(this.#timeoutMs)]));
      const checkedAt = new Date().toISOString();
      if (newer) {
        const items = this.#parse(newer.text);
        this.#etag = newer.etag;
        this.#change({ items, isSaved: await this.#save(newer.text, newer.etag) });
      }
      this.#change({ checkedAt, failure: null });
      if (this.get().isSaved) await this.#write(`${this.#path}/checked-at`, new Response(checkedAt)).catch(() => undefined);
    } catch (error) {
      if (signal.aborted) return;
      const failure = error instanceof ApiError ? error : new ApiError(200, 'Réponse illisible du serveur.');
      if (isRefused(failure)) await this.#erase();
      this.#change({ failure });
    } finally {
      this.#change({ isChecking: false });
    }
  }

  #parse(text: string): T[] {
    const items = JSON.parse(text);
    if (!Array.isArray(items)) throw new Error('not a list');
    // A server that lost its data must not empty the phones.
    if (!this.#canEmpty && items.length === 0 && this.get().items?.length) throw new ApiError(200, 'Le serveur n’a plus de données.');
    return items;
  }

  async #read(): Promise<void> {
    try {
      const cache = await caches.open(CACHE);
      const saved = await cache.match(this.#path);
      if (!saved) return;
      const items = this.#parse(await saved.text());
      const checkedAt = (await (await cache.match(`${this.#path}/checked-at`))?.text()) ?? null;
      this.#etag = saved.headers.get('ETag');
      this.#change({ items, checkedAt, isSaved: true });
    } catch {
      // Nothing readable here: the server will be asked for everything.
    }
  }

  /** The cache replaces an entry whole or not at all. */
  async #save(text: string, etag: string | null): Promise<boolean> {
    try {
      await this.#write(this.#path, new Response(text, { headers: etag === null ? {} : { ETag: etag } }));
      return true;
    } catch {
      return false;
    }
  }

  async #write(path: string, response: Response): Promise<void> {
    await (await caches.open(CACHE)).put(path, response);
  }

  async #erase(): Promise<void> {
    this.#etag = null;
    this.#change(NOTHING);
    try {
      const cache = await caches.open(CACHE);
      await Promise.all([this.#path, `${this.#path}/checked-at`].map((path) => cache.delete(path)));
    } catch {
      // A browser without a cache kept nothing.
    }
  }

  #change(part: Partial<Copy<T>>): void {
    this.#store.set({ ...this.get(), ...part });
  }
}
