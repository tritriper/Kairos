import type { Dated } from './personal.ts';

/** What a person keeps about one opportunity. Emptied, it stays as a trace: the other copies must learn it. */
export interface Entry extends Dated {
  /** Kept here too, in case the site stops publishing it. */
  name: string;
  favourite: boolean;
  done: boolean;
  note: string;
}

/** By identifier of the opportunity. */
export type Notebook = Record<string, Entry>;
