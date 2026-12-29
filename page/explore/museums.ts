import type { Opportunity } from '../../shared/opportunity.ts';
import { simplify } from '../../shared/place-name.ts';
import { EMPTY, isSameWord, linkOf, REGIONS } from './duplicates.ts';
import { distance } from './select.ts';

/** Say that it is a museum, not which one. */
const GENERIC = new Set('museum gallery art arts centre center heritage historic historical history house park public city regional district toi whare'.split(' '));
/** A position noted by hand may be that of the street, or of the middle of the town. */
const NEAR_KM = 1.2;
const SAME_NAME_KM = 3;
/** Among several that fit, how much farther the one with hours or with the very same name may be. */
const BONUS_KM = { hours: 0.3, name: 0.15 };

interface Museum {
  opportunity: Opportunity;
  /** The name, then each half of « Tāmaki Paenga Hira / Auckland War Memorial Museum ». */
  names: string[][];
  links: string[];
}

/** Museums that several sources give, each in one group. A source is only once in a group. */
export function sameMuseums(all: Opportunity[]): Opportunity[][] {
  const museums = all.map(read);
  const isOwnLink = ownLinks(museums);
  const pairs = museums.flatMap((a, index) =>
    museums.slice(index + 1).flatMap((b) => {
      const gap = gapOf(a, b, isOwnLink);
      return gap === null ? [] : [{ a: a.opportunity, b: b.opportunity, gap }];
    }));
  const groups = new Map(all.map((o) => [o, [o]]));
  for (const { a, b } of pairs.toSorted((one, other) => one.gap - other.gap)) {
    const together = [...groups.get(a)!, ...groups.get(b)!];
    if (new Set(together.map(({ source }) => source.id)).size < together.length) continue;
    for (const o of together) groups.set(o, together);
  }
  return [...new Set(groups.values())].filter((group) => group.length > 1);
}

const read = (o: Opportunity): Museum => ({
  opportunity: o,
  names: [...new Set([o.name, ...o.name.split(' / ')])].map(wordsOf),
  links: [o.source.url, o.officialUrl].flatMap((url) => (url ? [linkOf(url)] : [])),
});

const wordsOf = (name: string) => simplify(name).split(' ').filter((word) => word && !EMPTY.has(word));

/** A link that one source gives to several museums is that of the owner. */
function ownLinks(museums: Museum[]): (link: string) => boolean {
  const uses = Map.groupBy(museums.flatMap(({ opportunity, links }) => [...new Set(links)].map((link) => `${opportunity.source.id} ${link}`)), (use) => use);
  const common = new Set([...uses].flatMap(([use, { length }]) => (length > 1 ? [use.slice(use.indexOf(' ') + 1)] : [])));
  return (link) => !common.has(link);
}

/** Distance between two sheets of one museum, less what makes it more likely. Null when they are two museums. */
function gapOf(a: Museum, b: Museum, isOwnLink: (link: string) => boolean): number | null {
  const [one, other] = [a.opportunity, b.opportunity];
  if (one.source.id === other.source.id) return null;
  const km = distance(one.place, other.place);
  if (km > SAME_NAME_KM) return null;
  const places = new Set(simplify(`${one.place.name} ${other.place.name}`).split(' '));
  const pairs = a.names.flatMap((nameA) => b.names.map((nameB) => [nameA, nameB] as const));
  const isSameName = pairs.some(([nameA, nameB]) => nameA.length > 0 && isWithin(nameA, nameB) && isWithin(nameB, nameA));
  const isClose = isSameName
    || (km <= NEAR_KM && (a.links.some((link) => b.links.includes(link) && isOwnLink(link))
      || pairs.some(([nameA, nameB]) => isShortFor(nameA, nameB, places) || isShortFor(nameB, nameA, places))));
  if (!isClose) return null;
  const haveHours = [one, other].some(({ time }) => time.kind === 'recurring' && time.hours !== null);
  return km - (haveHours ? BONUS_KM.hours : 0) - (isSameName ? BONUS_KM.name : 0);
}

const isWithin = (short: string[], long: string[]) => short.every((word) => long.some((other) => isSameWord(word, other)));

/** « Te Papa », « Kauri Museum »: the usual name is part of the full one. « Nelson Museum » is not the « Nelson Car Museum ». */
function isShortFor(short: string[], long: string[], places: Set<string>): boolean {
  if (short.length === 0 || !isWithin(short, long)) return false;
  const isTelling = (word: string) => !GENERIC.has(word) && !REGIONS.has(word) && !places.has(word);
  return short.some(isTelling)
    || short.every((word, index) => isSameWord(word, long[index]!))
    || !long.some((word) => isTelling(word) && !short.includes(word));
}
