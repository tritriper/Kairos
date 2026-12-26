import type { Opportunity } from '../../shared/opportunity.ts';
import { changeAfter, readChangedAt, type Dated } from '../../shared/personal.ts';
import { TAGS, TYPES, type OpportunityType, type Tag } from '../../shared/vocabulary.ts';

/** Something the radar can weigh: a fine tag, or a whole type. */
export type InterestKey = Tag | OpportunityType;

export interface Axis {
  key: InterestKey;
  /** 1 to 5. Kept while it is off. */
  level: number;
}

/** What the person set. `off` holds types and axes, so that a type has a single switch everywhere. */
export interface Interests {
  axes: Axis[];
  off: InterestKey[];
}

export const LABELS: Record<InterestKey, string> = { ...TYPES, ...TAGS };
export const MAX_AXES = 10;
/** Fewer would not make a shape. */
export const MIN_AXES = 3;
export const NEUTRAL = 3;

const DEFAULT_AXES: InterestKey[] = [
  'festival', 'concert', 'electronic', 'food-drink', 'market',
  'official-race', 'social-run', 'walk', 'museum', 'hot-spring',
];

export const DEFAULT_INTERESTS: Interests = {
  axes: DEFAULT_AXES.map((key) => ({ key, level: NEUTRAL })),
  off: [],
};

const isKey = (value: unknown): value is InterestKey => typeof value === 'string' && Object.hasOwn(LABELS, value);
const clamp = (level: number) => Math.max(1, Math.min(5, Math.round(level)));

/** Reads what was saved on the phone, by this version or an older one. */
export function readInterests(saved: unknown): Interests {
  const { axes, off } = (saved ?? {}) as { axes?: unknown; off?: unknown };
  if (!Array.isArray(axes) || !Array.isArray(off)) return DEFAULT_INTERESTS;
  const kept = axes
    .filter((axis) => isKey(axis?.key) && Number.isFinite(axis.level))
    .map(({ key, level }) => ({ key, level: clamp(level) }));
  if (kept.length < MIN_AXES || kept.length > MAX_AXES) return DEFAULT_INTERESTS;
  return { axes: kept, off: off.filter(isKey) };
}

/** The radar as it is kept. Missing until the person sets something: the default one never replaces a real one. */
export type SavedInterests = Record<string, Interests & Dated>;

/** Reads what this phone or the server kept. Older versions kept the radar alone, without a date. */
export function readSavedInterests(saved: unknown): SavedInterests {
  const { radar = saved } = (saved ?? {}) as { radar?: unknown };
  const interests = readInterests(radar);
  if (interests === DEFAULT_INTERESTS) return {};
  return { radar: { ...interests, changedAt: readChangedAt((radar as Partial<Dated>).changedAt) } };
}

/**
 * Changes the radar. Before the server gave or took one, this one is built on the default, so its date stays near 1970:
 * a real one, set before a reinstallation, wins over it.
 */
export function changeRadar(mine: SavedInterests, server: SavedInterests, { axes, off }: Interests): SavedInterests {
  const old = mine.radar;
  const changedAt = server.radar ? changeAfter(old) : new Date(old ? Date.parse(old.changedAt) + 1 : 0).toISOString();
  return { radar: { axes, off, changedAt } };
}

export const isOn = (interests: Interests, key: InterestKey) => !interests.off.includes(key);

/** Turns a type or an axis off, or on again with the level it had. */
export function toggle(interests: Interests, key: InterestKey): Interests {
  const off = isOn(interests, key) ? [...interests.off, key] : interests.off.filter((other) => other !== key);
  return { ...interests, off };
}

/** Setting a level also turns the axis on. */
export function setLevel(interests: Interests, key: InterestKey, level: number): Interests {
  return {
    axes: interests.axes.map((axis) => (axis.key === key ? { key, level: clamp(level) } : axis)),
    off: interests.off.filter((other) => other !== key),
  };
}

/** Adds an axis, or removes it. Does nothing when that would leave too few or too many. */
export function toggleAxis(interests: Interests, key: InterestKey): Interests {
  const without = interests.axes.filter((axis) => axis.key !== key);
  const isRemoval = without.length < interests.axes.length;
  if (isRemoval ? without.length < MIN_AXES : without.length >= MAX_AXES) return interests;
  if (!isRemoval) return { ...interests, axes: [...without, { key, level: NEUTRAL }] };
  // A type keeps its switch in the list; a tag has no other one, so it cannot stay off.
  const isType = Object.hasOwn(TYPES, key);
  return { axes: without, off: interests.off.filter((other) => other !== key || isType) };
}

const axesOf = (interests: Interests, o: Opportunity) =>
  interests.axes.filter(({ key }) => key === o.type || (o.tags as InterestKey[]).includes(key));

/** False when every tag it has on the radar is off. Its type has its own switch. */
export function hasWantedTag(interests: Interests, o: Opportunity): boolean {
  const tags = axesOf(interests, o).filter(({ key }) => key !== o.type);
  return tags.length === 0 || tags.some(({ key }) => isOn(interests, key));
}

/** The axis that counts for an opportunity: the strongest one that is on. */
export function mainAxis(interests: Interests, o: Opportunity): Axis | null {
  return axesOf(interests, o)
    .filter(({ key }) => isOn(interests, key))
    .reduce<Axis | null>((best, axis) => (best && best.level >= axis.level ? best : axis), null);
}
