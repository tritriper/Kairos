import { TAGS, TYPES, type OpportunityType, type Tag } from '../../shared/vocabulary.ts';

/** `other`: an event of which nothing more is known. */
const OTHERS = { other: 'Autre événement' } as const;

/** Something with a level of its own, or that follows its family. */
export type Detail = Tag | 'market' | 'museum' | 'service' | keyof typeof OTHERS;

/** The seven branches of the radar. Four of them are also a type: they share its switch. */
export const FAMILIES = {
  music: { label: 'Musique et fêtes', details: ['festival', 'concert', 'electronic', 'light-art'] },
  culture: { label: 'Culture', details: ['theatre', 'exhibition', 'film', 'museum', 'heritage'] },
  local: { label: 'Vie locale', details: ['market', 'food-drink', 'community', 'workshop', 'family', 'spectator-sport', 'other', 'service'] },
  race: { label: 'Courir', details: ['official-race', 'social-run', 'trail'] },
  walk: { label: 'Marcher', details: ['short-walk', 'day-walk', 'multi-day-walk'] },
  nature: { label: 'Nature', details: ['beach', 'hot-spring', 'night-sky', 'wildlife'] },
  sleep: { label: 'Dormir', details: ['campsite', 'hut', 'hostel', 'van-site'] },
} as const satisfies Record<string, { label: string; details: readonly Detail[] }>;

export type Family = keyof typeof FAMILIES;
/** Everything that can be set. Only `event` has a switch and no level: its tags tell more. */
export type InterestKey = Family | Detail | OpportunityType;

export const FAMILY_KEYS = Object.keys(FAMILIES) as Family[];
export const detailsOf = (family: Family): readonly Detail[] => FAMILIES[family].details;

const HOMES = new Map<InterestKey, Family>(FAMILY_KEYS.flatMap((family) => detailsOf(family).map((detail) => [detail, family] as const)));
/** The family a detail belongs to. Null for a family, and for `event`. */
export const familyOf = (key: InterestKey): Family | null => HOMES.get(key) ?? null;
export const isFamily = (key: InterestKey): key is Family => Object.hasOwn(FAMILIES, key);

export const LABELS = {
  ...TYPES,
  ...TAGS,
  ...OTHERS,
  ...(Object.fromEntries(FAMILY_KEYS.map((family) => [family, FAMILIES[family].label])) as Record<Family, string>),
} satisfies Record<InterestKey, string>;

export const isKey = (value: unknown): value is InterestKey => typeof value === 'string' && Object.hasOwn(LABELS, value);
