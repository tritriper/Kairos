import { z } from 'zod';
import { TAGS, TYPES, type OpportunityType, type Tag } from './vocabulary.ts';

const httpUrl = z.url({ protocol: /^https?$/ });
const isoInstant = z.iso.datetime();

/** New Zealand wall-clock time: a day, or a day and a time. Never an offset. */
const localTime = z.union([
  z.iso.date(),
  z
    .string()
    .regex(/^.{10}T([01]\d|2[0-3]):[0-5]\d$/, 'attendu : AAAA-MM-JJ ou AAAA-MM-JJTHH:MM')
    .refine((time) => z.iso.date().safeParse(time.slice(0, 10)).success, 'ce jour n’existe pas'),
]);

const lastMinute = (time: string) => (time.length === 10 ? `${time}T23:59` : time);

/**
 * `end` is included: a day alone means until the end of that day.
 * Null when the site gives only a start: never invent an end, the app says it is unknown.
 */
const slot = z
  .strictObject({ start: localTime, end: localTime.nullable() })
  .refine((s) => s.end === null || s.start <= lastMinute(s.end), 'fin avant le début');

/** When it can be done. */
const timeRule = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('always') }),
  /** `hours` in OpenStreetMap `opening_hours` format; null = to be checked, never shown as open. */
  z.strictObject({ kind: z.literal('recurring'), hours: z.string().min(1).nullable() }),
  z.strictObject({ kind: z.literal('dated'), slots: z.array(slot).min(1) }),
  /** Needs enough daylight for its duration, and a look at the official alerts. */
  z.strictObject({ kind: z.literal('daylight'), alertsUrl: httpUrl.nullable() }),
]);

/** In NZ$. */
const price = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('free') }),
  z.strictObject({
    kind: z.literal('paid'),
    min: z.number().nonnegative().nullable(),
    max: z.number().nonnegative().nullable(),
  }).refine((p) => p.min === null || p.max === null || p.min <= p.max, 'maximum sous le minimum'),
  z.strictObject({ kind: z.literal('unknown') }),
]);

const inNewZealand = (p: { lat: number; lon: number }) =>
  p.lat > -48 && p.lat < -34 && ((p.lon > 166 && p.lon < 179) || (p.lon > -178 && p.lon < -175));

const place = z
  .strictObject({
    /** Town, park or region, as a person would say it. */
    name: z.string().trim().min(1),
    lat: z.number(),
    lon: z.number(),
    /** False when the position is only that of the town or the area. */
    exact: z.boolean(),
  })
  .refine(inNewZealand, 'hors de Nouvelle-Zélande');

/** What a source gives. The server adds the rest to make an `Opportunity`. */
export const draftSchema = z.strictObject({
  /** Identifier within the source. Must stay the same at each update, or favourites are lost. */
  key: z.string().min(1),
  type: z.enum(Object.keys(TYPES) as [OpportunityType, ...OpportunityType[]]),
  tags: z.array(z.enum(Object.keys(TAGS) as [Tag, ...Tag[]])),
  name: z.string().trim().min(1),
  summary: z.string().trim().min(1).nullable().default(null),
  place,
  time: timeRule,
  /** False when the date or the event itself still has to be confirmed. */
  confirmed: z.boolean().default(true),
  /** First day it opens again, for anything closed for now. */
  closedUntil: z.iso.date().nullable().default(null),
  minutes: z
    .strictObject({ min: z.number().positive(), max: z.number().positive() })
    .refine((m) => m.min <= m.max, 'maximum sous le minimum')
    .nullable()
    .default(null),
  price: price.default({ kind: 'unknown' }),
  interest: z
    .strictObject({ level: z.int().min(1).max(5), basis: z.enum(['rated', 'estimated']) })
    .nullable()
    .default(null),
  /** Facts specific to the type, shown as they are: French label → value. */
  details: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).default({}),
  /** Exact page the information comes from. */
  url: httpUrl,
  /** Page of the organiser or the place, when it is not `url`. */
  officialUrl: httpUrl.nullable().default(null),
  /** Only for a file that gathers several sites: the site this one comes from. */
  site: z.string().min(1).optional(),
  /** Date the information was read, when it is older than the fetch. */
  readAt: isoInstant.optional(),
  /** Date after which it should not be trusted. By default, see `sources/source.ts`. */
  expiresAt: isoInstant.optional(),
});

/** For an item without a sure position: the server looks for its town in the official place names. */
export const placeToFindSchema = z.strictObject({
  /** Shown as it is, like the `name` of a known place. */
  name: z.string().trim().min(1),
  /** Town, or address with commas from the most to the least precise. Never a venue alone. */
  near: z.string().trim().min(1),
  /** Region the site covers, to tell namesakes apart: « Coromandel », « Otago »… */
  region: z.string().trim().min(1).optional(),
  /** Position given by the site, when it is not reliable: kept only close to the town. */
  lat: z.number().optional(),
  lon: z.number().optional(),
});

/** For an item whose site gives a sure position and no town: the server says which town is near. */
export const placeToNameSchema = z.strictObject({ lat: z.number(), lon: z.number() });

type DraftInput = z.input<typeof draftSchema>;
type DraftPlace = DraftInput['place'] | z.input<typeof placeToFindSchema> | z.input<typeof placeToNameSchema>;

/** What a source's `map` returns. */
export type Draft = Omit<DraftInput, 'place'> & { place: DraftPlace };
type CheckedDraft = z.output<typeof draftSchema>;

export type Island = 'north' | 'south' | 'stewart' | 'chatham';

/** Anything to do or a place to sleep: the only shape the app shows. */
export type Opportunity = Omit<CheckedDraft, 'key' | 'place' | 'url' | 'site' | 'readAt' | 'expiresAt'> & {
  /** `<source>:<key>`. */
  id: string;
  place: CheckedDraft['place'] & { island: Island };
  source: { id: string; site: string; url: string; readAt: string; expiresAt: string };
};

/** Finds the island from the position, so that no source has to say it. */
export function islandAt(lat: number, lon: number): Island {
  if (lon < 0) return 'chatham';
  if (lat < -46.68 && lon < 168.4) return 'stewart';
  // Cook Strait runs diagonally: the Marlborough Sounds are as far north as Wellington.
  return lat < -41.75 || (lat < -40.45 && lon < 174.5) ? 'south' : 'north';
}

/** Last minute of the last slot, or null when it has no dates. An unknown end counts as the end of the start day. */
export function lastMoment(time: Opportunity['time']): string | null {
  if (time.kind !== 'dated') return null;
  return time.slots.map((s) => lastMinute(s.end ?? s.start.slice(0, 10))).reduce((a, b) => (a > b ? a : b));
}
