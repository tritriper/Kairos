import { merge, type Notebook } from '../../shared/notebook.ts';
import { ApiError } from '../api.ts';
import { createStore, type Store } from '../store.ts';
import { readNotebook } from './notebook.ts';

/** `waiting`: something here is not on the server yet. */
export type CopyState = 'copied' | 'waiting';

/** A note is written letter by letter: send it once the finger rests. */
const REST_MS = 1500;
const RETRY_MS = 60_000;

/** Keeps the notebook of this phone and the one of the server alike. The phone never waits for it. */
export class NotebookSync {
  readonly state: Store<CopyState>;
  readonly #phone: Store<Notebook>;
  readonly #server: Store<Notebook>;
  readonly #exchange: (mine: Notebook) => Promise<unknown>;
  #last: Promise<void> = Promise.resolve();
  #next: Promise<void> | null = null;
  #timer: ReturnType<typeof setTimeout> | undefined;

  /**
   * `server` is what the server had at the last exchange. `exchange` sends a notebook to it, and gives back the two put
   * together.
   */
  constructor(phone: Store<Notebook>, server: Store<Notebook>, exchange: (mine: Notebook) => Promise<unknown>) {
    this.#phone = phone;
    this.#server = server;
    this.#exchange = exchange;
    this.state = createStore(this.#compare());
    server.subscribe(() => this.state.set(this.#compare()));
    phone.subscribe(() => {
      this.state.set(this.#compare());
      this.#plan(REST_MS);
    });
  }

  /** Exchanges now, or once the exchange already running is over. */
  now(): Promise<void> {
    clearTimeout(this.#timer);
    if (!this.#next) {
      this.#next = this.#last.then(() => {
        this.#next = null;
        return this.#run();
      });
      this.#last = this.#next.catch(() => undefined);
    }
    return this.#next;
  }

  async #run(): Promise<void> {
    try {
      const answer = await this.#exchange(this.#phone.get());
      if (answer === null) throw new ApiError(0, 'Réponse illisible.');
      this.#server.set(readNotebook(answer));
      // The phone may have changed while the server was answering.
      const both = merge(this.#phone.get(), this.#server.get());
      if (both !== this.#phone.get()) this.#phone.set(both);
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      // Refused for good, or for lack of a code: only a change or an opening tries again.
      if (error.status === 0 || error.status >= 500) this.#plan(RETRY_MS);
    }
  }

  #plan(delay: number): void {
    clearTimeout(this.#timer);
    if (this.state.get() === 'waiting') this.#timer = setTimeout(() => void this.now(), delay);
  }

  #compare(): CopyState {
    return merge(this.#server.get(), this.#phone.get()) === this.#server.get() ? 'copied' : 'waiting';
  }
}
