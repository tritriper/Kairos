import { mkdirSync, renameSync, rmSync, statSync } from 'node:fs';
import path from 'node:path';
import { messageOf } from './reader.ts';
import type { Store } from './store.ts';

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
/** The middle of the night in New Zealand: the server does nothing else during the copy. */
const HOUR_UTC = 14;

/** Copies the database once a day, one file per day of the week: the last seven are kept. */
export class Backups {
  readonly #store: Store;
  readonly #folder: string;
  #timer: NodeJS.Timeout | undefined;

  constructor(store: Store, folder: string) {
    this.#store = store;
    this.#folder = folder;
  }

  /** Looks every hour, which is also the wait after a failure. */
  start(): void {
    this.runDue();
    this.#timer = setInterval(() => this.runDue(), HOUR_MS);
  }

  stop(): void {
    clearInterval(this.#timer);
  }

  /** Makes the copy of the day, unless it is there. A failure leaves the older copies alone. */
  runDue(now = Date.now()): void {
    const due = Math.floor((now - HOUR_UTC * HOUR_MS) / DAY_MS) * DAY_MS + HOUR_UTC * HOUR_MS;
    // 1 is Monday and 7 is Sunday.
    const file = path.join(this.#folder, `kairos-${new Date(due).getUTCDay() || 7}.db`);
    const partial = path.join(this.#folder, 'partial.db');
    try {
      if ((statSync(file, { throwIfNoEntry: false })?.mtimeMs ?? 0) >= due) return;
      mkdirSync(this.#folder, { recursive: true });
      // Left by a server killed during a copy.
      for (const left of [partial, `${partial}-journal`]) rmSync(left, { force: true });
      this.#store.copyTo(partial);
      renameSync(partial, file);
      console.log(`backup: ${path.basename(file)} written`);
    } catch (error) {
      console.error(`backup: failed: ${messageOf(error)}`);
    }
  }
}
