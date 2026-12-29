/** The streets of the country, as one file: the server fetches it, a phone can keep it. See ADR 0022. */
export interface StreetsFile {
  /** Changes with the content. */
  version: string;
  /** In bytes. */
  size: number;
}

/** What the server has of the streets, for the *Sources* page. */
export interface StreetsState {
  file: StreetsFile | null;
  /** From 0 to 1 while the server fetches a newer file, null otherwise. */
  progress: number | null;
  /** Why the last fetch failed. */
  error: string | null;
}

/** The most bytes the server gives at once. A phone keeps the file in parts of this size. */
export const PART_BYTES = 4 * 1024 ** 2;
