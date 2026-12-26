import type { Opportunity } from '../../shared/opportunity.ts';
import { hasHour } from './days.ts';
import { compare, haveOtherHours, linkOf, trace, type Trace } from './duplicates.ts';

/** What the screens show: an opportunity, once, whatever the number of sites that announce it. */
export type Idea = Opportunity & {
  /** The same event as other sources give it. */
  others?: Opportunity[];
  /** Identifiers of the ideas that may be the same event. */
  maybe?: string[];
};

/** The identifiers under which an idea may have been kept. */
export const idsOf = (idea: Pick<Idea, 'id' | 'others'>) => [idea.id, ...(idea.others ?? []).map((other) => other.id)];

/** Every page to read about an idea: where each source talks of it, then the official ones, each once. */
export function linksOf(idea: Idea) {
  const sources = [idea, ...(idea.others ?? [])];
  const seen = new Set(sources.map((o) => linkOf(o.source.url)));
  const official = sources.flatMap(({ officialUrl }) => {
    if (!officialUrl || seen.has(linkOf(officialUrl))) return [];
    seen.add(linkOf(officialUrl));
    return [officialUrl];
  });
  return { sources: sources.map((o) => ({ ...o.source, hasOtherHours: haveOtherHours(idea, o) })), official };
}

/** Ideas by the identifier of any of their sources: the one that speaks may change from one fetch to the next. */
export const byAnyId = (all: Idea[]) => new Map(all.flatMap((idea) => idsOf(idea).map((id) => [id, idea])));

/** Puts together what several sources say of the same event. The rest is given back as it is, in the same order. */
export function toIdeas(all: Opportunity[]): Idea[] {
  const traces = all.flatMap((o) => trace(o) ?? []);
  const traceOf = new Map(traces.map((one) => [one.opportunity.id, one]));
  const isOwnLink = ownLinks(traces);
  const groups = new Map(all.map((o) => [o.id, [o]]));
  const doubts: [string, string][] = [];
  for (const [a, b, verdict] of pairs(traces, isOwnLink)) {
    const [groupA, groupB] = [groups.get(a)!, groups.get(b)!];
    if (groupA === groupB) continue;
    // A vague sheet may look like two events that are not the same, such as a matinee and an evening.
    const isClear = groupA.every((o) => groupB.every((other) => compare(traceOf.get(o.id)!, traceOf.get(other.id)!, isOwnLink) !== 'different'));
    if (verdict === 'maybe' || !isClear) {
      doubts.push([a, b]);
      continue;
    }
    const together = [...groupA, ...groupB];
    for (const o of together) groups.set(o.id, together);
  }

  const ideas = new Map([...new Set(groups.values())].map((group) => [group, combine(group)]));
  const maybe = new Map<string, Set<string>>();
  for (const [a, b] of doubts) {
    const [idA, idB] = [ideas.get(groups.get(a)!)!.id, ideas.get(groups.get(b)!)!.id];
    if (idA === idB) continue;
    for (const [one, other] of [[idA, idB], [idB, idA]] as const) maybe.set(one, (maybe.get(one) ?? new Set()).add(other));
  }
  return [...ideas.values()].map((idea) => (maybe.has(idea.id) ? { ...idea, maybe: [...maybe.get(idea.id)!] } : idea));
}

/** The sure ones first, so that a doubt never takes the place of a certainty. */
function pairs(traces: Trace[], isOwnLink: (link: string) => boolean): [string, string, 'same' | 'maybe'][] {
  const found: [string, string, 'same' | 'maybe'][] = [];
  for (const [index, a] of traces.entries()) {
    for (let next = index + 1; next < traces.length; next += 1) {
      const b = traces[next]!;
      const verdict = compare(a, b, isOwnLink);
      if (verdict !== 'different') found.push([a.opportunity.id, b.opportunity.id, verdict]);
    }
  }
  return found.toSorted((a, b) => Number(a[2] === 'maybe') - Number(b[2] === 'maybe'));
}

/** A link that one source gives to several events is the page of a venue or an organiser. */
function ownLinks(traces: Trace[]): (link: string) => boolean {
  const users = new Map<string, string>();
  const common = new Set<string>();
  for (const { opportunity: { id, source }, links } of traces) {
    for (const link of new Set(links)) {
      const key = `${source.id} ${link}`;
      if (users.has(key) && users.get(key) !== id) common.add(link);
      users.set(key, id);
    }
  }
  return (link) => !common.has(link);
}

/** One sheet from several: the most reliable source speaks, the others fill in what it does not say, except about the time. */
function combine(group: Opportunity[]): Idea {
  if (group.length === 1) return group[0]!;
  const [first, ...others] = group.toSorted((a, b) => trust(b, group) - trust(a, group) || (a.id < b.id ? -1 : 1));
  const all = [first!, ...others];
  const known = <T>(read: (o: Opportunity) => T | null) => all.map(read).find((value) => value !== null) ?? null;
  return {
    ...first!,
    tags: [...new Set(all.flatMap((o) => o.tags))],
    // Without an exact position, « Town hall, Oamaru » still says more than « Oamaru ».
    place: (all.find((o) => o.place.exact) ?? all.find((o) => o.place.name.includes(',')) ?? first!).place,
    summary: known((o) => o.summary),
    minutes: known((o) => o.minutes),
    interest: known((o) => o.interest),
    closedUntil: known((o) => o.closedUntil),
    officialUrl: known((o) => o.officialUrl),
    price: (all.find((o) => o.price.kind !== 'unknown') ?? first!).price,
    details: { ...Object.assign({}, ...others.toReversed().map(({ details: { Date: _date, Horaires: _hours, ...rest } }) => rest)), ...first!.details },
    others,
  };
}

/** A weekly rhythm first, or its other weeks would be lost; then the official site, sure dates, known hours, the exact place. */
function trust(o: Opportunity, group: Opportunity[]): number {
  const isOfficial = group.some((other) => other !== o && other.officialUrl !== null && linkOf(other.officialUrl) === linkOf(o.source.url));
  const { time } = o;
  const hasHours = time.kind === 'dated' ? time.slots.every((slot) => hasHour(slot.start)) : true;
  const flags = [time.kind === 'recurring', isOfficial, o.confirmed, hasHours, o.place.exact, o.summary !== null];
  return flags.reduce((sum, flag) => sum * 2 + Number(flag), 0);
}
