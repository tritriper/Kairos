import type { SourceDescription } from '../shared/api.ts';
import type { Draft } from '../shared/opportunity.ts';

/** What the server hands to a source while it reads. */
export interface ReadContext {
  /** `fetch` for sources: throws on an HTTP error, waits between calls, retries when asked to slow down. */
  fetch: (url: string | URL, init?: RequestInit) => Promise<Response>;
  /** Values pasted by the maintainer, by field name. */
  secrets: Record<string, string>;
  /** Path of the imported file. Empty for a source that is fetched. */
  file: string;
  /** How many items are enough, during « Tester ». Null for a full read. */
  limit: number | null;
}

/** One folder of `sources/`. `T` is an item as the site gives it. */
export interface Source<T = unknown> extends SourceDescription {
  /** Hours between two fetches. Required unless the source is `once` or `failed`. */
  everyHours?: number;
  /** Milliseconds between two calls. */
  pauseMs?: number;
  /** Days before an item without dates should no longer be trusted. */
  validDays: number;
  /** Yields the items one by one. Must throw when something is missing: a partial read is never kept. */
  read: (context: ReadContext) => AsyncIterable<T>;
  /** Turns an item into an opportunity, or null for one that is out of scope. Unknown stays unknown. */
  map: (item: T) => Draft | null;
}

/** Declares a source, checking its shape. */
export function defineSource<T>(source: Source<T>): Source {
  return source as unknown as Source;
}

/** Plain text of a piece of HTML, or null when nothing is left. */
export function plainText(html: string | null | undefined): string | null {
  const entities: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
  const text = (html ?? '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&#(x?)([\da-f]+);/gi, (_, hex, code) => String.fromCodePoint(parseInt(code, hex ? 16 : 10)))
    .replace(/&(\w+);/g, (whole, name) => entities[name] ?? whole)
    .replace(/\s+/g, ' ')
    .trim();
  return text || null;
}
