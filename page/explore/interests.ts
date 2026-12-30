import type { Opportunity } from '../../shared/opportunity.ts';
import { detailsOf, FAMILY_KEYS, familyOf, isFamily, type Family, type InterestKey } from './families.ts';

export interface Axis {
  key: InterestKey;
  /** 1 to 5. Kept while it is off. */
  level: number;
}

/** What the person set. A detail that is in neither list follows its family. See ADR 0023. */
export interface Interests {
  /** The seven families, then the details set apart. */
  axes: Axis[];
  /** Families, details and types that are off. */
  off: InterestKey[];
}

export const NEUTRAL = 3;
/** At this level an interest is off: nobody asks for the least and expects to see it. */
export const LOWEST = 1;

/** Nothing set: everything shows, and counts the same. */
export const DEFAULT_INTERESTS: Interests = {
  axes: FAMILY_KEYS.map((key) => ({ key, level: NEUTRAL })),
  off: [],
};

export const clamp = (level: number) => Math.max(LOWEST, Math.min(5, Math.round(level)));
const ownLevel = ({ axes }: Interests, key: InterestKey) => axes.find((axis) => axis.key === key)?.level;

/** The level of a family, or of a detail: its own, or else the one of its family. */
export function levelOf(interests: Interests, key: InterestKey): number {
  const family = familyOf(key);
  return ownLevel(interests, key) ?? (family && ownLevel(interests, family)) ?? NEUTRAL;
}

/** Whether a detail no longer follows its family. */
export const isApart = (interests: Interests, key: InterestKey) =>
  familyOf(key) !== null && (interests.off.includes(key) || ownLevel(interests, key) !== undefined);

/** Off by itself, whatever its family. */
const isCut = (interests: Interests, key: InterestKey) => interests.off.includes(key) || ownLevel(interests, key) === LOWEST;

/** A family that is off takes all its details with it, even those set apart. */
export function isOn(interests: Interests, key: InterestKey): boolean {
  const family = familyOf(key);
  return !isCut(interests, key) && (family === null || !isCut(interests, family));
}

/** The same without this key, or with it at another level. Families keep their place. */
function withLevel(axes: Axis[], key: InterestKey, level: number | null): Axis[] {
  if (level === null) return axes.filter((axis) => axis.key !== key);
  if (axes.some((axis) => axis.key === key)) return axes.map((axis) => (axis.key === key ? { key, level } : axis));
  return [...axes, { key, level }];
}

/** Turns a family on again. */
const wake = ({ axes, off }: Interests, family: InterestKey): Interests => ({
  axes: axes.map((axis) => (axis.key === family && axis.level === LOWEST ? { key: family, level: NEUTRAL } : axis)),
  off: off.filter((key) => key !== family),
});

/** Makes room for one detail to be on. When its whole family was off, the others stay off. */
function wakeFor(interests: Interests, key: InterestKey): Interests {
  const family = familyOf(key);
  if (!family || isOn(interests, family)) return interests;
  const others = detailsOf(family).filter((detail) => detail !== key && !isCut(interests, detail));
  const awake = wake(interests, family);
  return { ...awake, off: [...awake.off, ...others] };
}

/** Turns anything off, or on again with the level it had, unless that one kept it off. */
export function toggle(interests: Interests, key: InterestKey): Interests {
  if (isOn(interests, key)) return { ...interests, off: [...interests.off, key] };
  if (familyOf(key) === null) return wake(interests, key);
  const { axes, off } = wakeFor(interests, key);
  return {
    axes: axes.filter((axis) => axis.key !== key || axis.level !== LOWEST),
    off: off.filter((other) => other !== key),
  };
}

/**
 * Setting a level also turns on, except the lowest one. A detail set to the level of its family follows it again.
 * The same object when nothing changes: a finger moves a lot.
 */
export function setLevel(interests: Interests, key: InterestKey, asked: number): Interests {
  const level = clamp(asked);
  const family = familyOf(key);
  const awake = level === LOWEST ? interests : wakeFor(interests, key);
  const own = family && level === levelOf(awake, family) ? null : level;
  if (awake === interests && !interests.off.includes(key) && (ownLevel(interests, key) ?? null) === own) return interests;
  return { axes: withLevel(awake.axes, key, own), off: awake.off.filter((other) => other !== key) };
}

/** Makes every detail follow its family again. */
export function follow({ axes, off }: Interests, family: Family): Interests {
  const isOther = (key: InterestKey) => familyOf(key) !== family;
  return { axes: axes.filter(({ key }) => isOther(key)), off: off.filter(isOther) };
}

/** What an opportunity is first: its type when it says enough, or else the tags that make it precise. */
function mainKeys({ type, tags }: Opportunity): InterestKey[] {
  if (type === 'event') {
    // Who it is for does not tell what it is: a concert for families is a concert.
    const kinds = tags.filter((tag) => tag !== 'family');
    return [kinds, tags].find((some) => some.length > 0) ?? ['other'];
  }
  // Every trail race is also an official one: trail says more.
  if (type === 'race' && tags.includes('trail')) return ['trail'];
  const own = isFamily(type) ? tags.filter((tag) => familyOf(tag) === type) : [];
  return own.length > 0 ? own : [type];
}

/** False when all that it is, is off. Its type has its own switch, told apart: see `Selection`. */
export function hasWantedTag(interests: Interests, o: Opportunity): boolean {
  return mainKeys(o).some((key) => key === o.type || isOn(interests, key) || (familyOf(key) === o.type && !isCut(interests, key)));
}

/**
 * What counts for an opportunity: the strongest of what it is first, or anything else it has that was raised.
 * Null when it is off.
 */
export function mainAxis(interests: Interests, o: Opportunity): Axis | null {
  if (!isOn(interests, o.type) || !hasWantedTag(interests, o)) return null;
  const first = mainKeys(o);
  const homes = new Set(first.map((key) => familyOf(key) ?? key));
  // A level that only comes from the same family says nothing more: it must not hide a detail set lower.
  const raised = o.tags.filter((tag) =>
    !first.includes(tag) && levelOf(interests, tag) > NEUTRAL && (!homes.has(familyOf(tag)!) || isApart(interests, tag)));
  return [...first, ...raised]
    .filter((key) => isOn(interests, key))
    .map((key) => ({ key, level: levelOf(interests, key) }))
    .reduce<Axis | null>((best, axis) => (best && best.level >= axis.level ? best : axis), null);
}
