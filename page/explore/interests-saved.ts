import { readChangedAt, type Dated } from '../../shared/personal.ts';
import { detailsOf, FAMILY_KEYS, familyOf, isKey, type Detail, type Family, type InterestKey } from './families.ts';
import { clamp, DEFAULT_INTERESTS, LOWEST, NEUTRAL, type Axis, type Interests } from './interests.ts';

/** The radar as it is kept. Missing until the person sets something: the default one never replaces a real one. */
export type SavedInterests = Record<string, Interests & Dated>;

/** Reads what was saved, by this version or an older one. */
export function readInterests(saved: unknown): Interests {
  const { axes, off } = (saved ?? {}) as { axes?: unknown; off?: unknown };
  if (!Array.isArray(axes) || !Array.isArray(off)) return DEFAULT_INTERESTS;
  const levels = new Map<InterestKey, number>(
    axes.filter((axis) => isKey(axis?.key) && Number.isFinite(axis.level)).map(({ key, level }) => [key, clamp(level)]),
  );
  if (levels.size === 0) return DEFAULT_INTERESTS;
  const cut = [...new Set(off.filter(isKey))];
  // These three came with the families, and are always kept since.
  if (!levels.has('music') && !levels.has('culture') && !levels.has('local')) return fromTenAxes(levels, cut);
  return {
    axes: [
      ...FAMILY_KEYS.map((key) => ({ key, level: levels.get(key) ?? NEUTRAL })),
      ...[...levels].filter(([key]) => familyOf(key)).map(([key, level]) => ({ key, level })),
    ],
    off: cut,
  };
}

/** Reads what this phone or the server kept. Older versions kept the radar alone, without a date. */
export function readSavedInterests(saved: unknown): SavedInterests {
  const { radar = saved } = (saved ?? {}) as { radar?: unknown };
  const interests = readInterests(radar);
  if (interests === DEFAULT_INTERESTS) return {};
  return { radar: { ...interests, changedAt: readChangedAt((radar as Partial<Dated>).changedAt) } };
}

/**
 * Until version 0.3, a radar had 3 to 10 axes, each a tag or a type. A tag that was not on it counted like its type, or 3.
 * Every level is kept: a family takes the most common one of its details, and the others are set apart.
 */
function fromTenAxes(old: Map<InterestKey, number>, cut: InterestKey[]): Interests {
  const isEventOff = cut.includes('event') || old.get('event') === LOWEST;
  /** The strongest of the two counted. */
  const levelOf = (detail: Detail, family: Family) => {
    const type = detailTypes.has(detail) ? detail : isEventFamily(family) ? 'event' : family;
    const own = old.get(detail);
    if (own !== undefined && (own === LOWEST || cut.includes(detail))) return own;
    const ofType = type === 'event' && isEventOff ? undefined : old.get(type);
    return Math.max(own ?? 0, ofType ?? 0) || NEUTRAL;
  };
  const families: Axis[] = [];
  const apart: Axis[] = [];
  for (const family of FAMILY_KEYS) {
    const details = detailsOf(family).map((key) => ({ key, level: levelOf(key, family) }));
    const level = old.get(family) ?? mostCommon(details.map((detail) => detail.level));
    families.push({ key: family, level });
    apart.push(...details.filter((detail) => detail.level !== level));
  }
  return { axes: [...families, ...apart], off: isEventOff ? [...new Set<InterestKey>([...cut, 'event'])] : cut };
}

/** Details that are a type: their level was already the one of all they hold. */
const detailTypes = new Set<InterestKey>(['market', 'museum', 'service']);
/** The families made of events. The others are a type. */
const isEventFamily = (family: Family) => family === 'music' || family === 'culture' || family === 'local';

/** Never the lowest, which would turn off the rest of the family. When several are as common, the closest to neutral. */
function mostCommon(levels: number[]): number {
  const count = (level: number) => levels.filter((other) => other === level).length;
  return levels
    .filter((level) => level !== LOWEST)
    .toSorted((a, b) => count(b) - count(a) || Math.abs(a - NEUTRAL) - Math.abs(b - NEUTRAL) || a - b)[0] ?? NEUTRAL;
}
