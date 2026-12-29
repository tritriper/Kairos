import type { SourceDescription } from '../shared/api.ts';
import type { Draft } from '../shared/opportunity.ts';

/** What the server hands to a source while it reads. */
export interface ReadContext {
  /**
   * `fetch` for sources: one call at a time with a pause, retries when the site is busy, throws on an HTTP error,
   * with the status as `cause`.
   */
  fetch: (url: string | URL, init?: RequestInit) => Promise<Response>;
  /** Values pasted by the maintainer, by field name. */
  secrets: Record<string, string>;
  /** Path of the imported file. Empty for a source that is fetched. */
  file: string;
  /** How many items are enough, during « Tester ». Null for a full read. */
  limit: number | null;
  /** Fires when the read must stop. Pass it to anything slow that does not go through `fetch`. */
  signal: AbortSignal;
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

// The named entities found in event texts; accented letters matter for Māori and French names.
const ENTITIES = new Map(
  Object.entries({
    amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
    lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', ndash: '–', mdash: '—', hellip: '…', bull: '•', middot: '·',
    eacute: 'é', egrave: 'è', ecirc: 'ê', agrave: 'à', acirc: 'â', ccedil: 'ç', icirc: 'î', ocirc: 'ô', ucirc: 'û',
    amacr: 'ā', emacr: 'ē', imacr: 'ī', omacr: 'ō', umacr: 'ū', Amacr: 'Ā', Omacr: 'Ō',
    pound: '£', euro: '€', deg: '°', frac12: '½', times: '×', copy: '©', reg: '®', trade: '™',
  }),
);

/** Plain text of a piece of HTML, or null when nothing is left. */
export function plainText(html: string | null | undefined): string | null {
  const text = (html ?? '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&#(x?)([\da-f]+);/gi, (whole, hex, digits) => {
      const code = parseInt(digits, hex ? 16 : 10);
      return code <= 0x10ffff ? String.fromCodePoint(code) : whole;
    })
    .replace(/&(\w+);/g, (whole, name) => ENTITIES.get(name) ?? whole)
    .replace(/\s+/g, ' ')
    .trim();
  return text || null;
}

/** The link when it is a web address, or null: organisers type anything. */
export function webAddress(link: string | null | undefined): string | null {
  const url = URL.parse(link?.trim() ?? '');
  return url && /^https?:$/.test(url.protocol) ? url.href : null;
}
