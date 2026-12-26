import { merge, type Notebook } from '../../shared/notebook.ts';
import { ApiError } from '../api.ts';
import { createStore, type Store } from '../store.ts';
import { readNotebook } from './notebook.ts';

/** `waiting`: something here is not on the server yet, or nobody knows. */
export type CopyState = 'copied' | 'waiting';

/** A note is written letter by letter: send it once the finger rests. */
const REST_MS = 1500;

/** Keeps the notebook of this phone and the one of the server alike. The phone never waits for it. */
export class NotebookSync {
  readonly state: Store<CopyState> = createStore<CopyState>('waiting');
  readonly #phone: Store<Notebook>;
  readonly #exchange: (mine: Notebook) => Promise<unknown>;
  #server: Notebook | null = null;
  #last: Promise<void> = Promise.resolve();
  #timer: ReturnType<typeof setTimeout> | undefined;

  /** `exchange` sends a notebook to the server, and gives back the two put together. */
  constructor(phone: Store<Notebook>, exchange: (mine: Notebook) => Promise<unknown>) {
    this.#phone = phone;
    this.#exchange = exchange;
    phone.subscribe(() => {
      this.#refresh();
      if (this.state.get() === 'copied') return;
      clearTimeout(this.#timer);
      this.#timer = setTimeout(() => void this.now(), REST_MS);
    });
  }

  /** Exchanges, after the exchange already running if any. On a failure, the next change or opening tries again. */
  now(): Promise<void> {
    clearTimeout(this.#timer);
    this.#last = this.#last.then(() => this.#run());
    return this.#last;
  }

  async #run(): Promise<void> {
    try {
      this.#server = readNotebook(await this.#exchange(this.#phone.get()));
    } catch (error) {
      if (error instanceof ApiError) return;
      throw error;
    }
    // The phone may have changed while the server was answering.
    const both = merge(this.#phone.get(), this.#server);
    if (both === this.#phone.get()) this.#refresh();
    else this.#phone.set(both);
  }

  #refresh(): void {
    const isCopied = this.#server !== null && merge(this.#server, this.#phone.get()) === this.#server;
    this.state.set(isCopied ? 'copied' : 'waiting');
  }
}
