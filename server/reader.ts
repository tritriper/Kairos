import { setTimeout as sleep } from 'node:timers/promises';
import { z } from 'zod';
import { fr } from 'zod/locales';
import type { OptionalField, Rejection } from '../shared/api.ts';
import {
  draftSchema, islandAt, lastMoment, placeToFindSchema, placeToNameSchema, type Draft, type Opportunity,
} from '../shared/opportunity.ts';
import type { ReadContext, Source } from '../sources/source.ts';
import { distanceKm, type PlaceFinder } from './place-finder.ts';
import type { Places } from './places.ts';

// Reasons for a refusal are shown to the maintainer.
z.config(fr());

const DAY_MS = 86_400_000;
export const DEFAULT_PAUSE_MS = 1000;
const REQUEST_TIMEOUT_MS = 60_000;
const RETRY_STATUS = new Set([429, 502, 503, 504]);
const MAX_RETRIES = 2;
const MAX_REASONS = 20;
/** A venue farther than this from its town is a mistake of the site. */
const IN_TOWN_KM = 15;
const USER_AGENT = 'Mozilla/5.0 (compatible; Kairos/1.0; personal use)';

export interface ReadResult {
  read: number;
  opportunities: Opportunity[];
  rejected: Rejection[];
}

export interface ReadOptions {
  secrets: Record<string, string>;
  /** Masks the tokens. Applied before any text is cut: half a token would no longer be recognised. */
  redact: <T>(value: T) => T;
  /** Finds the position of items that only name a town. Only the tests of the other sources go without. */
  places?: Pick<Places, 'finder'>;
  file?: string;
  limit?: number;
  signal: AbortSignal;
}

/** Reads a source and checks every item. Throws when the read is incomplete. */
export async function readSource(source: Source, options: ReadOptions): Promise<ReadResult> {
  const now = new Date();
  const limit = options.limit ?? null;
  const { redact, signal } = options;
  const context: ReadContext = {
    fetch: politeFetch(source.pauseMs ?? DEFAULT_PAUSE_MS, options),
    secrets: options.secrets,
    file: options.file ?? '',
    limit,
    signal,
  };
  // Another site: the pause of the source does not apply.
  const fetchPlaces = politeFetch(DEFAULT_PAUSE_MS, options);
  const kept = new Map<string, Opportunity>();
  const rejected = new Map<string, Rejection>();
  const reject = (fullReason: string, item: unknown) => {
    const wanted = excerpt(redact(fullReason));
    const reason = rejected.has(wanted) || rejected.size < MAX_REASONS ? wanted : 'autres raisons';
    const known = rejected.get(reason);
    if (known) known.count += 1;
    else rejected.set(reason, { reason, count: 1, example: excerpt(redact(item)) });
  };

  let read = 0;
  for await (const item of interruptible(source.read(context), signal)) {
    read += 1;
    let draft: Draft | null = null;
    try {
      draft = source.map(item);
    } catch (error) {
      reject(`lecture impossible : ${messageOf(error)}`, item);
    }
    if (draft !== null) {
      // Outside the `try`: without the place names, the whole read is incomplete.
      const finder = needsPlaces(draft) ? await options.places?.finder(fetchPlaces) : undefined;
      const outcome = finder ? locate(draft, finder) : draft;
      const result = typeof outcome === 'string' ? outcome : complete(source, outcome, now);
      if (typeof result === 'string') reject(result, item);
      else if (kept.has(result.id)) reject('identifiant en double', item);
      else kept.set(result.id, result);
    }
    if (limit !== null && read >= limit) break;
  }
  return { read, opportunities: [...kept.values()], rejected: [...rejected.values()] };
}

/** Stops waiting for an item as soon as the signal says so, even when the source never answers. */
async function* interruptible<T>(items: AsyncIterable<T>, signal: AbortSignal): AsyncGenerator<T> {
  const iterator = items[Symbol.asyncIterator]();
  const stopped = Promise.withResolvers<never>();
  const stop = () => stopped.reject(signal.reason);
  signal.addEventListener('abort', stop, { once: true });
  // Nobody may be waiting when it fires.
  stopped.promise.catch(() => undefined);
  try {
    for (;;) {
      signal.throwIfAborted();
      const next = await Promise.race([iterator.next(), stopped.promise]);
      if (next.done) return;
      yield next.value;
    }
  } finally {
    signal.removeEventListener('abort', stop);
    // Not awaited: a stuck source would never finish its cleanup.
    void iterator.return?.().catch(() => undefined);
  }
}

// An imported file may hold anything.
const needsPlaces = ({ place }: Draft) => typeof place === 'object' && place !== null && ('near' in place || !('name' in place));

/** Gives a draft the position of its town, or the town of its position, or says in one line why it cannot. */
function locate(draft: Draft, finder: PlaceFinder): Draft | string {
  if (!('near' in draft.place)) {
    const point = placeToNameSchema.safeParse(draft.place);
    if (!point.success) return firstIssue(point.error, 'place');
    const name = finder.nameAt(point.data);
    return name === null ? 'aucun lieu connu à cet endroit' : { ...draft, place: { name, ...point.data, exact: true } };
  }
  const checked = placeToFindSchema.safeParse(draft.place);
  if (!checked.success) return firstIssue(checked.error, 'place');
  const { name, near, region, lat, lon } = checked.data;
  const found = finder.find(near, region);
  if (typeof found === 'string') return found;
  if (lat !== undefined && lon !== undefined && distanceKm(found, { lat, lon }) <= IN_TOWN_KM) {
    return { ...draft, place: { name, lat, lon, exact: true } };
  }
  return { ...draft, place: { name, lat: found.lat, lon: found.lon, exact: false } };
}

function firstIssue(error: z.ZodError, ...within: string[]): string {
  const issue = error.issues[0];
  return `${[...within, ...(issue?.path ?? [])].join('.') || 'fiche'} : ${issue?.message}`;
}

/** Makes an opportunity from a draft, or says in one line why it cannot. */
function complete(source: Source, draft: Draft, now: Date): Opportunity | string {
  const checked = draftSchema.safeParse(draft);
  if (!checked.success) return firstIssue(checked.error);
  const { key, place, url, site, readAt, expiresAt, ...rest } = checked.data;
  const readDate = readAt ? new Date(readAt) : now;
  // Dated items stay useful until they end; one more day covers any time zone.
  const last = lastMoment(rest.time);
  const expiry = last ? Date.parse(`${last}Z`) + DAY_MS : readDate.getTime() + source.validDays * DAY_MS;
  return {
    id: `${source.id}:${key}`,
    ...rest,
    place: { ...place, island: islandAt(place.lat, place.lon) },
    source: {
      id: source.id,
      site: site ?? source.name,
      url,
      readAt: readDate.toISOString(),
      expiresAt: expiresAt ?? new Date(expiry).toISOString(),
    },
  };
}

/** Counts, for each optional field, the opportunities that have it. */
export function countFields(opportunities: Opportunity[]): { name: OptionalField; filled: number }[] {
  const tests: Record<OptionalField, (o: Opportunity) => boolean> = {
    summary: (o) => o.summary !== null,
    position: (o) => o.place.exact,
    hours: (o) => o.time.kind !== 'recurring' || o.time.hours !== null,
    minutes: (o) => o.minutes !== null,
    price: (o) => o.price.kind !== 'unknown',
    interest: (o) => o.interest !== null,
    details: (o) => Object.keys(o.details).length > 0,
    officialUrl: (o) => o.officialUrl !== null,
  };
  return Object.entries(tests).map(([name, has]) => ({
    name: name as OptionalField,
    filled: opportunities.filter(has).length,
  }));
}

/** One call at a time, a pause between two, and a second chance when the site is busy. */
export function politeFetch(pauseMs: number, { signal, redact }: Pick<ReadOptions, 'signal' | 'redact'>): ReadContext['fetch'] {
  let previous = 0;
  let queue: Promise<unknown> = Promise.resolve();
  const call: ReadContext['fetch'] = async (url, init = {}) => {
    for (let attempt = 0; ; attempt += 1) {
      await sleep(Math.max(0, previous + pauseMs - Date.now()), undefined, { signal });
      previous = Date.now();
      const headers = new Headers(init.headers);
      if (!headers.has('user-agent')) headers.set('user-agent', USER_AGENT);
      const response = await fetch(url, {
        ...init,
        headers,
        signal: AbortSignal.any([signal, AbortSignal.timeout(REQUEST_TIMEOUT_MS)]),
      });
      if (response.ok) return response;
      const body = excerpt(redact(await response.text()));
      if (attempt >= MAX_RETRIES || !RETRY_STATUS.has(response.status)) {
        const message = `HTTP ${response.status} sur ${new URL(url).host} : ${body || 'réponse vide'}`;
        throw new Error(message, { cause: response.status });
      }
      const asked = Number(response.headers.get('retry-after')) || 0;
      await sleep(Math.min(Math.max(asked * 1000, pauseMs * 2 ** (attempt + 1)), 120_000), undefined, { signal });
    }
  };
  return (url, init) => {
    const answer = queue.then(() => call(url, init));
    queue = answer.catch(() => undefined);
    return answer;
  };
}

/** Message of an error, with the network cause that Node hides behind « fetch failed ». */
export function messageOf(error: unknown): string {
  if (!(error instanceof Error)) return String(error);
  if (error.name === 'TimeoutError') return 'Le site n’a pas répondu à temps.';
  return error.cause instanceof Error ? `${error.message} (${error.cause.message})` : error.message;
}

function excerpt(value: unknown): string {
  const text = typeof value === 'string' ? value : (JSON.stringify(value) ?? '');
  return text.replace(/\s+/g, ' ').trim().slice(0, 300);
}
