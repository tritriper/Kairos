/** What a person keeps about one opportunity. Emptied, it stays as a trace: the other copies must learn it. */
export interface Entry {
  /** Kept here too, in case the site stops publishing it. */
  name: string;
  favourite: boolean;
  done: boolean;
  note: string;
  /** ISO instant with milliseconds: they compare as text. */
  changedAt: string;
}

/** By identifier of the opportunity. */
export type Notebook = Record<string, Entry>;

/** Takes from the other copy what changed later there. Gives back the same object when there is nothing to take. */
export function merge(mine: Notebook, other: Notebook): Notebook {
  const newer = Object.entries(other).filter(([id, entry]) => !mine[id] || entry.changedAt > mine[id].changedAt);
  return newer.length === 0 ? mine : { ...mine, ...Object.fromEntries(newer) };
}
